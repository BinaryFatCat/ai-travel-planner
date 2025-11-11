// js/app.js —— 科大讯飞 IAT + 高德导航 + 动态定位（原生录音最终版）
const byId = (id) => document.getElementById(id);
function setRecUI(state) {
  const btn = byId("recordButton");
  btn.disabled = state === "processing" || recording;
  switch (state) {
    case "idle":
      btn.innerHTML = '<i class="fas fa-microphone mr-2"></i>语音录入';
      btn.disabled = false;
      btn.className = btn.className.replace(/bg-\w+-600/, "bg-green-600");
      break;
    case "recording":
      btn.innerHTML = '<i class="fas fa-stop mr-2 animate-pulse"></i>录制中';
      btn.disabled = false;
      btn.className = btn.className.replace(/bg-\w+-600/, "bg-red-600");
      break;
    case "processing":
      btn.innerHTML = '<i class="fas fa-spinner mr-2 animate-spin"></i>识别中…';
      btn.disabled = true;
      break;
  }
}
/* ---------- 全局锁：防止键盘/鼠标重复触发 ---------- */
let recordingLock = false; // true 表示“正在录”或“正在初始化”

/* ========== 原生录音 ========== */
let audioCtx = null; // AudioContext
let recorderWorklet = null; // AudioWorkletNode
let recording = false; // 状态锁
let wavBlob = null; // 最终音频文件

// 启动录音
async function nativeRecStart() {
  if (recording) return;
  recording = true;
  setRecUI("recording");

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  audioCtx = new (window.AudioContext || window.webkitAudioContext)({
    sampleRate: 16000, // 固定 16 kHz，减小数据量
  });

  await audioCtx.resume();
  const source = audioCtx.createMediaStreamSource(stream);

  // ✅ 修复 1. 去掉 URL 创建时的多余空格（虽然这里没空格，但统一习惯）
  await audioCtx.audioWorklet.addModule(
    URL.createObjectURL(
      new Blob(
        [
          `
class RecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = new Float32Array(0);
    // ✅ 修复 2. 监听主线程“要数据”指令并回传
    this.port.onmessage = (e) => {
      if (e.data.cmd === 'getBuf') {
        this.port.postMessage({ cmd: 'returnBuf', buf: this.buf });
        this.buf = new Float32Array(0); // 清空缓存
      }
    };
  }
  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const chunk = input[0];
    this.buf = Float32Array.from([...this.buf, ...chunk]);
    return true;
  }
}
registerProcessor('recorder-worklet', RecorderProcessor);
          `,
        ],
        { type: "application/javascript" }
      )
    )
  );

  recorderWorklet = new AudioWorkletNode(audioCtx, "recorder-worklet");
  source.connect(recorderWorklet);
}

// 停止录音并返回 wav Blob
async function nativeRecStop() {
  if (!recording) return null;
  recording = false;
  setRecUI("idle");

  // ✅ 修复 3. 先发消息再等待回传，避免永远挂起
  return new Promise((resolve) => {
    recorderWorklet.port.onmessage = (e) => {
      if (e.data.cmd === "returnBuf") {
        const blob = encodeL16(e.data.buf);
        resolve(blob);
      }
    };
    recorderWorklet.port.postMessage({ cmd: "getBuf" });
  }).then((blob) => {
    recorderWorklet.disconnect();
    audioCtx.close();
    recorderWorklet = null;
    audioCtx = null;
    return blob;
  });
}

/* ---------- 纯 L16 PCM 流（无 WAV 头） ---------- */
function encodeL16(samples) {
  const len = samples.length;
  const buf = new ArrayBuffer(len * 2);
  const view = new DataView(buf);
  for (let i = 0; i < len; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(i * 2, s * 0x7fff, true); // 小端 16-bit
  }
  return new Blob([buf], { type: "application/octet-stream" });
}

// 修改toggleRec函数中的音频处理部分
async function toggleRec() {
  const raw = byId("xfyunKey").value.trim() || localStorage.getItem("xfyunKey");
  if (!raw) {
    alert("请先填写科大讯飞密钥");
    return;
  }
  const [appid, apiKey, apiSecret] = raw.split(/\s+/);
  if (!appid || !apiKey || !apiSecret) {
    alert("密钥格式错误，请使用空格分隔appid、apiKey和apiSecret");
    return;
  }
  if (!recording) {
    try {
      setRecUI("recording");
      await nativeRecStart();
    } catch (e) {
      console.error(e);
      alert("麦克风打开失败，请检查权限");
      setRecUI("idle");
    }
  } else {
    try {
      // 修改音频编码处理 - 直接转换为Base64，不使用Data URL
      const base64 = await new Promise((r, rej) => {
        const reader = new FileReader();
        reader.onload = (e) => {
          // 直接获取Base64部分，不包含data:application/octet-stream;base64,前缀
          const dataURL = e.target.result;
          const base64Data = dataURL.split(",")[1];
          r(base64Data);
        };
        reader.onerror = (e) => rej(e);
        reader.readAsDataURL(blob);
      });

      console.log("发送到讯飞API的音频数据长度:", base64.length);

      // 添加超时和错误处理
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15000);

      const res = await fetch("http://localhost:3000/api/xfyun-iat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          speech: base64,
          appid,
          apiKey,
          apiSecret,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(`HTTP错误: ${res.status} - ${errorText}`);
      }

      const data = await res.json();
      if (data.text) {
        byId("userInput").value += data.text;
      } else {
        alert("识别失败：" + (data.error || "未知错误"));
        console.error("讯飞API返回错误:", data);
      }
    } catch (e) {
      console.error("语音识别过程错误:", e);
      alert(e.name === "AbortError" ? "语音识别超时" : e.message || "识别出错");
    } finally {
      setRecUI("idle");
    }
  }
}

(function () {
  /* ---------- 工具 ---------- */

  /* ---------- 地图 ---------- */
  let map;
  let navLine;
  let startMarker, endMarker;

  window.onAmapLoaded = async function () {
    console.log("[地图] 脚本加载完成");
    byId("mapLoading").style.display = "none";
    const amapKey =
      byId("amapKey").value.trim() || localStorage.getItem("amapKey");
    if (!amapKey) {
      alert("请先填写高德地图 API Key 并保存");
      return;
    }
    map = new AMap.Map("map", { center: [116.397428, 39.90923], zoom: 11 });
    const target = byId("targetInput").value.trim();
    if (target) await setMapCenterByTarget(target);
  };

  async function initMap() {
    const amapKey =
      byId("amapKey").value.trim() || localStorage.getItem("amapKey");
    if (!amapKey) return;
    const script = document.createElement("script");
    script.src = `https://webapi.amap.com/maps?v=2.0&key=${amapKey}&callback=onAmapLoaded`;
    document.head.appendChild(script);
  }

  /* 动态定位：经纬度 or 地名 */
  async function setMapCenterByTarget(target) {
    if (!target || !map) return;
    let lnglat;
    if (target.includes(",")) {
      const [lng, lat] = target.split(",").map(Number);
      if (Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
        lnglat = [lng, lat];
      } else {
        alert("经纬度格式错误");
        return;
      }
    } else {
      try {
        const res = await fetch("http://localhost:3000/api/geocode", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ address: target }),
        });
        const json = await res.json();
        if (json.location) {
          const [lng, lat] = json.location.split(",").map(Number);
          lnglat = [lng, lat];
        } else {
          alert("未能找到该地址");
          return;
        }
      } catch (e) {
        console.error(e);
        alert("地理编码失败");
        return;
      }
    }
    map.setCenter(lnglat);
    map.setZoom(12);
  }

  /* ---------- 语音录入（原生版） ---------- */
  async function toggleRec() {
    const raw =
      byId("xfyunKey").value.trim() || localStorage.getItem("xfyunKey");
    if (!raw) {
      alert("请先填写科大讯飞密钥");
      return;
    }
    const [appid, apiKey, apiSecret] = raw.split(/\s+/);
    if (!appid || !apiKey || !apiSecret) {
      alert("密钥格式错误，请使用空格分隔appid、apiKey和apiSecret");
      return;
    }
    if (!recording) {
      try {
        setRecUI("recording");
        await nativeRecStart();
      } catch (e) {
        console.error(e);
        alert("麦克风打开失败，请检查权限");
        setRecUI("idle");
      }
    } else {
      try {
        setRecUI("processing");
        const blob = await nativeRecStop();
        if (!blob || blob.size === 0) throw new Error("未采集到音频");

        // 优化音频编码处理
        const base64 = await new Promise((r, rej) => {
          const reader = new FileReader();
          reader.onload = (e) => r(e.target.result.split(",")[1]);
          reader.onerror = (e) => rej(e);
          reader.readAsDataURL(blob);
        });

        console.log("发送到讯飞API的音频数据长度:", base64.length);

        // 添加超时和错误处理
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        const res = await fetch("http://localhost:3000/api/xfyun-iat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            speech: base64,
            appid,
            apiKey,
            apiSecret,
            format: "pcm",
            sampleRate: 16000,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!res.ok) {
          const errorText = await res.text();
          throw new Error(`HTTP错误: ${res.status} - ${errorText}`);
        }

        const data = await res.json();
        if (data.text) {
          byId("userInput").value += data.text;
        } else {
          alert("识别失败：" + (data.error || "未知错误"));
          console.error("讯飞API返回错误:", data);
        }
      } catch (e) {
        console.error("语音识别过程错误:", e);
        alert(
          e.name === "AbortError" ? "语音识别超时" : e.message || "识别出错"
        );
      } finally {
        setRecUI("idle");
      }
    }
  }

  /* ---------- 生成计划（Qwen） ---------- */
  async function genPlan() {
    const input = byId("userInput").value.trim();
    if (!input) {
      alert("请输入旅行需求");
      return;
    }
    const qwenKey =
      byId("qwenKey").value.trim() || localStorage.getItem("qwenKey");
    if (!qwenKey || qwenKey === "sk-1234567890abcdef") {
      alert("请先填写正确的 Qwen API Key");
      return;
    }
    byId("loadingIndicator").classList.remove("hidden");
    try {
      const res = await fetch("http://localhost:3000/api/generate-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: input, key: qwenKey }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const plan = data.output?.text || "AI 未返回内容";
      byId("planContent").innerHTML = marked.parse(plan);
      byId("travelPlan").classList.remove("hidden");
    } catch (e) {
      console.error(e);
      alert("生成失败：" + e.message);
    } finally {
      byId("loadingIndicator").classList.add("hidden");
    }
  }

  /* ---------- 导航：驾车路线规划 ---------- */
  async function navigate() {
    const start = byId("startInput").value.trim();
    const target = byId("targetInput").value.trim();
    if (!start || !target) {
      alert("请输入起始位置和目标位置");
      return;
    }
    const amapKey =
      byId("amapKey").value.trim() || localStorage.getItem("amapKey");
    if (!amapKey) {
      alert("请先填写高德地图 API Key");
      return;
    }
    if (navLine) {
      map.remove(navLine);
      navLine = null;
    }
    if (startMarker) {
      map.remove(startMarker);
      startMarker = null;
    }
    if (endMarker) {
      map.remove(endMarker);
      endMarker = null;
    }
    try {
      const res = await fetch("http://localhost:3000/api/driving-direction", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origin: start, destination: target, amapKey }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (data.status !== "1") throw new Error(data.info || "路线规划失败");
      const path = [];
      data.route.paths[0].steps.forEach((s) =>
        s.polyline.split(";").forEach((p) => {
          const [lng, lat] = p.split(",").map(Number);
          path.push([lng, lat]);
        })
      );
      navLine = new AMap.Polyline({
        path,
        strokeColor: "#3366FF",
        strokeWeight: 5,
        strokeOpacity: 0.8,
        zIndex: 50,
      });
      navLine.setMap(map);
      startMarker = new AMap.Marker({
        position: path[0],
        icon: new AMap.Icon({
          size: new AMap.Size(24, 32),
          image:
            "https://a.amap.com/jsapi_demos/static/demo-center/icons/dir-marker-via.png",
        }),
        offset: new AMap.Pixel(-12, -32),
      });
      endMarker = new AMap.Marker({
        position: path[path.length - 1],
        icon: new AMap.Icon({
          size: new AMap.Size(24, 32),
          image:
            "https://a.amap.com/jsapi_demos/static/demo-center/icons/dir-marker-via.png",
        }),
        offset: new AMap.Pixel(-12, -32),
      });
      startMarker.setMap(map);
      endMarker.setMap(map);
      map.setFitView([navLine]);
    } catch (e) {
      console.error(e);
      alert("导航失败：" + e.message);
    }
  }

  /* ---------- 工具：保存密钥 ---------- */
  function saveKeys() {
    ["amapKey", "amapWebKey", "qwenKey", "xfyunKey"].forEach((k) =>
      localStorage.setItem(k, byId(k).value.trim())
    );
    alert("配置已保存（刷新后生效）");
  }

  /* ---------- 初始化 ---------- */
  // 检查浏览器兼容性
  function checkBrowserCompatibility() {
    const hasGetUserMedia = !!(
      navigator.mediaDevices && navigator.mediaDevices.getUserMedia
    );
    const hasAudioContext = !!(
      window.AudioContext || window.webkitAudioContext
    );
    const hasWorklet = !!(
      window.AudioWorkletNode && window.AudioWorkletProcessor
    );

    if (!hasGetUserMedia) {
      showError(
        "您的浏览器不支持语音录制功能，请使用Chrome、Firefox或Edge浏览器"
      );
      return false;
    }
    if (!hasAudioContext) {
      showError("您的浏览器不支持音频处理功能，请升级浏览器");
      return false;
    }

    return true;
  }

  // 初始化时检查兼容性
  (function () {
    // 原有的DOMContentLoaded事件处理
    document.addEventListener("DOMContentLoaded", () => {
      // 添加兼容性检查
      if (!checkBrowserCompatibility()) {
        document.getElementById("recordButton").disabled = true;
        document.getElementById("recordButton").title =
          "您的浏览器不支持语音录制功能";
      }

      // 其他初始化代码...
      initMap();
      byId("recordButton").addEventListener("click", toggleRec);
      byId("generatePlan").addEventListener("click", genPlan);
      byId("navButton").addEventListener("click", navigate);
      byId("saveApiKeys").addEventListener("click", saveKeys);

      // 加载保存的密钥
      byId("amapKey").value = localStorage.getItem("amapKey") || "";
      byId("amapWebKey").value = localStorage.getItem("amapWebKey") || "";
      byId("qwenKey").value = localStorage.getItem("qwenKey") || "";
      byId("xfyunKey").value = localStorage.getItem("xfyunKey") || "";
    });
  })();

  /* ==========  空格快捷键录音（带锁防重复）  ========== */
  document.addEventListener("keydown", (e) => {
    if (e.code === "Space" && !e.repeat && !recording && !recordingLock) {
      // ✅ 加锁判断
      e.preventDefault();
      toggleRec();
    }
  });
})();
