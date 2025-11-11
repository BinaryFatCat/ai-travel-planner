// Qwen大语言模型API调用 → 后端代理
class TravelPlanner {
  constructor(apiKey) {
    this.apiKey = apiKey;
    // ① 改成后端代理地址
    this.apiUrl = 'http://localhost:3000/api/generate-plan';
  }

  async generatePlan(userInput) {
    try {
      // ② 发给后端，后端再去调 DashScope
      const response = await fetch(this.apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: userInput, key: this.apiKey })
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      // 后端直接返回 DashScope 原结构
      return data.output?.text || 'AI 未返回内容';
    } catch (error) {
      console.error('生成旅行计划失败:', error);
      throw error;
    }
  }
}