// API密钥配置管理（js/settings.js）
class ApiKeyManager {
    constructor() {
        this.storageKey = 'travel_planner_api_keys';
    }
    
    // 保存API密钥
    saveKeys(keys) {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(keys));
            return true;
        } catch (error) {
            console.error('保存API密钥失败:', error);
            return false;
        }
    }
    
    // 读取API密钥
    getKeys() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            return stored ? JSON.parse(stored) : {};
        } catch (error) {
            console.error('读取API密钥失败:', error);
            return {};
        }
    }
    
    // 验证密钥格式
    validateKey(key, type) {
        if (!key || typeof key !== 'string') return false;
        
        switch (type) {
            case 'amap':
                return /^[a-zA-Z0-9]{32}$/.test(key);
            case 'xfyun':
                return /^[a-zA-Z0-9]{32}$/.test(key);
            case 'qwen':
                return /^sk-[a-zA-Z0-9]{48}$/.test(key);
            default:
                return false;
        }
    }
    
    // 清除密钥
    clearKeys() {
        localStorage.removeItem(this.storageKey);
    }
}