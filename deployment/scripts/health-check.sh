#!/bin/bash

# MPANGO Chat SDK 系统健康检查脚本
# 使用方法: ./health-check.sh [环境: dev/staging/prod] [超时时间(秒)]

ENVIRONMENT=${1:-"dev"}
TIMEOUT=${2:-5}
EXIT_CODE=0

echo "===== MPANGO Chat SDK 系统健康检查 - $ENVIRONMENT 环境 ===="
echo "检查时间: $(date)"
echo ""

# 定义颜色
GREEN="\033[0;32m"
RED="\033[0;31m"
YELLOW="\033[0;33m"
NC="\033[0m" # No Color

# 检查API服务
check_api() {
  echo "[检查] API服务"
  API_URL="http://localhost:3000/health"
  
  if [ "$ENVIRONMENT" != "dev" ]; then
    # 根据环境设置不同的API地址
    API_URL="https://api-mpango-chat-$ENVIRONMENT.example.com/health"
  fi
  
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time $TIMEOUT $API_URL)
  
  if [ "$STATUS" == "200" ]; then
    echo -e "${GREEN}[✓] API服务正常${NC}"
  else
    echo -e "${RED}[✗] API服务异常 - HTTP状态码: $STATUS${NC}"
    EXIT_CODE=1
  fi
}

# 检查WebSocket服务
check_websocket() {
  echo "[检查] WebSocket服务"
  WS_POD_COUNT=$(kubectl get pods -l app=mpango-websocket --no-headers | grep -c "Running")
  
  if [ $WS_POD_COUNT -gt 0 ]; then
    echo -e "${GREEN}[✓] WebSocket服务正常 - 运行中的Pod数: $WS_POD_COUNT${NC}"
  else
    echo -e "${RED}[✗] WebSocket服务异常 - 无运行中的Pod${NC}"
    EXIT_CODE=1
  fi
}

# 检查管理后台
check_admin() {
  echo "[检查] 管理后台"
  ADMIN_URL="http://localhost:5000"
  
  if [ "$ENVIRONMENT" != "dev" ]; then
    ADMIN_URL="https://admin-mpango-chat-$ENVIRONMENT.example.com"
  fi
  
  STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time $TIMEOUT $ADMIN_URL)
  
  if [ "$STATUS" == "200" ] || [ "$STATUS" == "302" ]; then
    echo -e "${GREEN}[✓] 管理后台正常${NC}"
  else
    echo -e "${RED}[✗] 管理后台异常 - HTTP状态码: $STATUS${NC}"
    EXIT_CODE=1
  fi
}

# 检查MongoDB
check_mongodb() {
  echo "[检查] MongoDB数据库"
  MONGODB_POD=$(kubectl get pods -l app=mongodb --no-headers | grep "Running" | awk '{print $1}')
  
  if [ -n "$MONGODB_POD" ]; then
    DB_STATUS=$(kubectl exec -it $MONGODB_POD -- mongo --eval "db.stats()" mongodb://localhost:27017/mpango-chat 2>/dev/null)
    
    if [ $? -eq 0 ]; then
      echo -e "${GREEN}[✓] MongoDB数据库正常${NC}"
    else
      echo -e "${RED}[✗] MongoDB数据库异常${NC}"
      EXIT_CODE=1
    fi
  else
    echo -e "${RED}[✗] MongoDB Pod未运行${NC}"
    EXIT_CODE=1
  fi
}

# 检查Redis
check_redis() {
  echo "[检查] Redis缓存"
  REDIS_POD=$(kubectl get pods -l app=redis --no-headers | grep "Running" | awk '{print $1}')
  
  if [ -n "$REDIS_POD" ]; then
    REDIS_STATUS=$(kubectl exec -it $REDIS_POD -- redis-cli ping 2>/dev/null)
    
    if [ "$REDIS_STATUS" == "PONG" ]; then
      echo -e "${GREEN}[✓] Redis缓存正常${NC}"
    else
      echo -e "${RED}[✗] Redis缓存异常${NC}"
      EXIT_CODE=1
    fi
  else
    echo -e "${RED}[✗] Redis Pod未运行${NC}"
    EXIT_CODE=1
  fi
}

# 检查资源使用情况
check_resources() {
  echo "[检查] 系统资源使用情况"
  
  # 检查Pod状态
  echo "Pod状态:"
  PENDING_PODS=$(kubectl get pods --all-namespaces --no-headers | grep -c "Pending")
  ERROR_PODS=$(kubectl get pods --all-namespaces --no-headers | grep -c "Error")
  
  if [ $PENDING_PODS -gt 0 ]; then
    echo -e "${YELLOW}[!] 存在 $PENDING_PODS 个Pending状态的Pod${NC}"
  fi
  
  if [ $ERROR_PODS -gt 0 ]; then
    echo -e "${RED}[✗] 存在 $ERROR_PODS 个Error状态的Pod${NC}"
    EXIT_CODE=1
  fi
  
  if [ $PENDING_PODS -eq 0 ] && [ $ERROR_PODS -eq 0 ]; then
    echo -e "${GREEN}[✓] 所有Pod状态正常${NC}"
  fi
  
  # 检查节点资源
  echo "节点资源:"
  kubectl top nodes --no-headers | awk '{print $1, "CPU:", $3, "内存:", $5}'
}

# 执行所有检查
check_api
check_websocket
check_admin
check_mongodb
check_redis
check_resources

echo ""
echo "===== 健康检查完成 ===="

if [ $EXIT_CODE -eq 0 ]; then
  echo -e "${GREEN}系统状态: 正常${NC}"
else
  echo -e "${RED}系统状态: 异常，请检查上面的错误信息${NC}"
fi

exit $EXIT_CODE