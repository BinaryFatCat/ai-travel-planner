# 使用官方Node.js运行时作为基础镜像
FROM node:18-alpine

# 设置工作目录
WORKDIR /app

# 复制package.json文件
COPY package*.json ./
COPY backend/package*.json ./backend/

# 安装依赖
RUN npm install
RUN cd backend && npm install

# 复制项目文件
COPY . .

# 暴露端口
EXPOSE 3000

# 设置环境变量
ENV NODE_ENV=production

# 启动应用 - 修复CMD指令
CMD ["node", "start.js"]