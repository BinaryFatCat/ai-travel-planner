// 高德地图初始化
class TravelMap {
    constructor(mapContainerId, amapKey) {
        this.map = null;
        this.markers = [];
        this.mapContainerId = mapContainerId;
        this.amapKey = amapKey;
    }
    
    init() {
        // 加载高德地图API
        const script = document.createElement('script');
        script.src = `https://webapi.amap.com/maps?v=2.0&key=${amapTestKey}`;
        script.async = true;
        script.onload = () => this.initializeMap();
        document.head.appendChild(script);
    }
    
    initializeMap() {
        console.log('【调试】initializeMap 被调用');
        this.map = new AMap.Map(this.mapContainerId, {
            center: [116.397428, 39.90923], // 北京
            zoom: 11,
            viewMode: '3D'
        });
    }
    
    addMarker(lng, lat, title) {
        const marker = new AMap.Marker({
            position: [lng, lat],
            title: title
        });
        marker.setMap(this.map);
        this.markers.push(marker);
    }
    
    clearMarkers() {
        this.markers.forEach(marker => marker.setMap(null));
        this.markers = [];
    }
}