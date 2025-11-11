// 简单的静态服务器，用于Docker容器中同时提供前端和后端服务
import express from "express";
import { join, dirname } from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import WebSocket from "ws";
import crypto from "crypto";
import fetch from "node-fetch";
import { URL } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;
process.env["NODE_TLS_REJECT_UNAUTHORIZED"] = 0;

/* ---------- 基础中间件 ---------- */
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(__dirname));

app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// API路由（从server.js复制过来）
/* ---------- 1. 高德 Key 校验（占位） ---------- */
app.post("/api/map-key", (req, res) => {
  const { key } = req.body;
  return key
    ? res.json({ valid: true })
    : res.status(400).json({ valid: false });
});

/* ---------- 2. Qwen 文本生成代理 ---------- */
app.post("/api/generate-plan", async (req, res) => {
  const { prompt, key } = req.body;
  if (!key) return res.status(400).json({ error: "缺少 Qwen Key" });
  try {
    const rsp = await fetch(
      "https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: "qwen-turbo",
          input: {
            messages: [
              {
                role: "system",
                content:
                  "你是专业旅行规划师，请根据用户需求生成简洁清晰的 3-5 天行程表，用中文 Markdown 分点输出。",
              },
              { role: "user", content: prompt },
            ],
          },
          parameters: { result_format: "text" },
        }),
      }
    );
    const data = await rsp.json();
    return res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "后端代理失败", details: e.message });
  }
});

/* ---------- 3. 科大讯飞 IAT WebSocket 代理（修复认证问题） ---------- */

app.post("/api/xfyun-iat", async (req, res) => {
  const { speech, appid, apiKey, apiSecret } = req.body;
  if (!speech || !appid || !apiKey || !apiSecret)
    return res.status(400).json({ error: "缺少参数" });

  try {
    // 生成签名
    const date = new Date().toUTCString().replace("UTC", "GMT");
    const host = "iat-api.xfyun.cn";
    const path = "/v2/iat";
    
    // 构造签名原文
    const signatureOrigin = `host: ${host}\ndate: ${date}\nGET ${path} HTTP/1.1`;
    
    // 使用HMAC-SHA256计算签名
    const signature = crypto
      .createHmac("sha256", apiSecret)
      .update(signatureOrigin)
      .digest("base64");
    
    // 构造授权原文
    const authorizationOrigin = `api_key="${apiKey}", algorithm="hmac-sha256", headers="host date request-line", signature="${signature}"`;
    
    // 对authorization进行Base64编码
    const authorization = Buffer.from(authorizationOrigin).toString("base64");
    
    // 对URL参数进行编码
    const encodedDate = encodeURIComponent(date);
    const encodedHost = encodeURIComponent(host);
    const encodedAuth = encodeURIComponent(authorization);
    
    // 构建WebSocket URL
    const wsUrl = `wss://${host}${path}?authorization=${encodedAuth}&date=${encodedDate}&host=${encodedHost}`;
    
    console.log("========== 调试信息 ==========");
    console.log("date:", date);
    console.log("signatureOrigin:", signatureOrigin);
    console.log("signature:", signature);
    console.log("authorizationOrigin:", authorizationOrigin);
    console.log("authorization:", authorization);
    console.log("WebSocket URL:", wsUrl);
    console.log("==============================");
    
    const ws = new WebSocket(wsUrl);
    let resultText = "";
    let isClosed = false;

    ws.on("open", () => {
      console.log("WebSocket连接已建立");
      ws.send(
        JSON.stringify({
          common: { app_id: appid },
          business: { language: "zh_cn", domain: "iat", accent: "mandarin" },
          data: {
            status: 2, // 0:第一帧，1:中间帧，2:最后一帧
            format: "audio/L16;rate=16000",
            encoding: "raw",
            audio: speech,
          },
        })
      );
    });

    ws.on("message", (buf) => {
      const msg = JSON.parse(buf.toString());
      if (msg.data?.result) {
        resultText += msg.data.result.ws
          .map((item) => item.cw.map((c) => c.w).join(""))
          .join("");
      }
      if (msg.data?.status === 2 && !isClosed) {
        isClosed = true;
        ws.close();
        res.json({ text: resultText });
      }
    });

    ws.on("error", (err) => {
      console.error("WebSocket错误:", err);
      if (!isClosed) {
        isClosed = true;
        res.status(500).json({ error: "WebSocket 错误", details: err.message });
      }
    });
    
    ws.on("close", (code, reason) => {
      console.log("WebSocket连接关闭: code=" + code + ", reason=" + reason);
      if (!isClosed && code !== 1000) {
        isClosed = true;
        res.status(500).json({ 
          error: "WebSocket连接意外关闭", 
          code: code,
          reason: reason.toString() 
        });
      }
    });
    
    // 设置超时
    setTimeout(() => {
      if (!isClosed) {
        isClosed = true;
        ws.close();
        res.status(500).json({ error: "请求超时" });
      }
    }, 15000);
    
  } catch (error) {
    console.error("处理请求时出错:", error);
    res.status(500).json({ error: "服务器内部错误", details: error.message });
  }
});

/* ---------- 4. 高德地理编码代理（前端传 key） ---------- */
app.post("/api/geocode", async (req, res) => {
  const { address, amapKey } = req.body;
  if (!address || !amapKey)
    return res.status(400).json({ error: "缺少 address 或 amapKey" });
  try {
    const url = new URL("https://restapi.amap.com/v3/geocode/geo");
    url.searchParams.set("key", amapKey);
    url.searchParams.set("address", address);
    const rsp = await fetch(url.href);
    const data = await rsp.json();
    if (data.status === "1" && data.geocodes?.length) {
      return res.json({ location: data.geocodes[0].location });
    }
    return res.status(404).json({ error: "未找到该地址" });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "地理编码失败", details: e.message });
  }
});

/* ---------- 5. 高德驾车路线规划代理（前端传 key） ---------- */
app.post("/api/driving-direction", async (req, res) => {
  const { origin, destination, amapKey } = req.body;
  if (!origin || !destination || !amapKey) {
    return res
      .status(400)
      .json({ error: "缺少 origin / destination / amapKey" });
  }
  try {
    const url = new URL("https://restapi.amap.com/v3/direction/driving");
    url.searchParams.set("key", amapKey);
    url.searchParams.set("origin", origin);
    url.searchParams.set("destination", destination);
    const rsp = await fetch(url.href);
    const data = await rsp.json();
    return res.json(data);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: "路线规划失败", details: e.message });
  }
});

// 默认路由，返回index.html
app.get("/", (req, res) => {
  res.sendFile(join(__dirname, "index.html"));
});

/* ---------- 启动 ---------- */
app.listen(PORT, () => console.log(`Server ready → http://localhost:${PORT}`));