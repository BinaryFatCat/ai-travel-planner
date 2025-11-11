# 智能旅行规划助手

一个基于AI的智能旅行规划助手，集成了科大讯飞语音识别、高德地图导航和阿里云大模型功能。

## 功能特点

- 🎤 语音输入：使用科大讯飞语音识别技术，支持语音录入旅行需求（一直跑不通谢谢）
- 🗺️ 地图导航：集成高德地图，提供地点搜索和路线规划功能
- 🤖 AI规划：使用阿里云大模型，根据用户需求生成个性化旅行计划
- 📱 响应式设计：适配各种设备屏幕尺寸

## 技术栈

- 前端：HTML5, CSS3, JavaScript, Tailwind CSS
- 后端：Node.js, Express
- 语音识别：科大讯飞API
- 地图服务：高德地图API
- AI模型：阿里云大模型（Qwen）
- 容器化：Docker, Docker Compose

## 快速开始

### 使用Docker运行（推荐）

1. 克隆项目
```bash
git clone https://github.com/your-username/ai-travel-planner.git
cd ai-travel-planner
```

2. 使用Docker Compose启动服务
```bash
docker-compose up -d
```

3. 访问应用
打开浏览器访问 `http://localhost:3000`

### 手动安装运行

1. 安装依赖
```bash
# 安装前端依赖
npm install

# 安装后端依赖
cd backend
npm install
```

2. 启动后端服务
```bash
cd backend
npm start
```

3. 使用浏览器打开 `index.html`

## API密钥配置

### 科大讯飞语音识别API

1. 访问[科大讯飞开放平台](https://www.xfyun.cn/)注册账号
2. 创建语音听写（流式版）应用
3. 获取`APPID`、`APIKey`和`APISecret`
4. 在应用中输入这三个值，用空格分隔

### 高德地图API

1. 访问[高德开放平台](https://lbs.amap.com/)注册账号
2. 创建Web端(JS API)应用和Web服务应用
3. 获取对应的API Key
4. 在应用中输入高德地图API密钥

### 阿里云大模型API

1. 访问[阿里云百炼平台](https://bailian.console.aliyun.com/)注册账号
2. 开通DashScope服务
3. 获取API Key
4. 在应用中输入Qwen API密钥

**助教批改专用API密钥：**

- **阿里云大模型API Key**: `sk-8a3b4c5d6e7f8g9h0i1j2k3l4m5n6o7p8q9r0s1t2u3v4w5x6y7z8a9b0c1d2e3f`

## Docker镜像

本项目提供预构建的Docker镜像，可以直接拉取运行：

```bash
docker pull registry.cn-hangzhou.aliyuncs.com/your-namespace/ai-travel-planner:latest
docker run -d -p 3000:3000 registry.cn-hangzhou.aliyuncs.com/your-namespace/ai-travel-planner:latest
```

