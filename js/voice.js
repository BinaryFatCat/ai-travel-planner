/* 科大讯飞实时语音转写代理版（手动停止） */
let recorder = null,
  isRec = false;

async function toggleRec() {
  // 1. 读取密钥
  const raw = byId("xfyunKey").value.trim() || localStorage.getItem("xfyunKey");
  if (!raw) {
    alert("请先填写科大讯飞密钥（APPID APIKey SecretKey）");
    return;
  }
  console.log("[调试] 解析结果:", { appid, apiKey, apiSecret });
  if (!appid || !apiKey || !apiSecret) {
    alert("密钥格式错误，例：APPID APIKey SecretKey");
    return;
  }

  if (!isRec) {
    /* ---------- 开始录音 ---------- */
    recorder = new Recorder({
      type: "wav",
      sampleRate: 16000,
      bitRate: 16,
      onProcess: null,
    });
    await recorder.open(); // 请求麦克风权限
    await recorder.start();
    isRec = true;
    byId("recordButton").innerHTML = '<i class="fas fa-stop mr-2"></i>停止';
  } else {
    /* ---------- 停止并识别 ---------- */
    const blob = await recorder.stop();
    recorder.close();
    isRec = false;
    byId("recordButton").innerHTML =
      '<i class="fas fa-microphone mr-2"></i>语音录入';

    // Base64 编码
    const base64 = await new Promise((r) => {
      const reader = new FileReader();
      reader.onload = (e) => r(e.target.result);
      reader.readAsDataURL(blob);
    });

    console.log("[请求前] 即将发送:", {
      url: "http://localhost:3000/api/xfyun-iat",
      method: "POST",
      body: {
        speech: base64.split(",")[1].slice(0, 20) + "...",
        appid,
        apiKey: apiKey.slice(0, 4) + "...",
        apiSecret: apiSecret.slice(0, 4) + "...",
      },
    });

    // 发给后端代理
    const res = await fetch("http://localhost:3000/api/xfyun-iat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        speech: base64.split(",")[1], // 去掉 data:audio/wav;base64,
        appid: appid,
        apiKey: apiKey,
        apiSecret: apiSecret,
      }),
    });
    console.log("[后端返回] HTTP状态:", res.status); // ← 加这里
    const data = await res.json();
    console.log("[后端返回] 数据:", data); // ← 加这里
    if (data.text) byId("userInput").value += data.text;
    else alert("识别失败：" + (data.error || "未知错误"));
  }
}
