#!/bin/bash

# MongoDB数据库恢复脚本
# 使用方法: ./restore-database.sh [备份文件路径]

# 配置变量
BACKUP_FILE=${1:-""}
TEMP_DIR="/tmp/mongodb-restore"

# 检查备份文件是否存在
if [ -z "$BACKUP_FILE" ] || [ ! -f "$BACKUP_FILE" ]; then
  echo "错误: 请提供有效的备份文件路径"
  echo "使用方法: ./restore-database.sh [备份文件路径]"
  exit 1
fi

echo "开始恢复数据库..."

# 创建临时目录
mkdir -p $TEMP_DIR

# 解压备份文件
echo "解压备份文件..."
tar -xzf $BACKUP_FILE -C $TEMP_DIR

# 获取解压后的目录名称
BACKUP_DIR=$(ls -d $TEMP_DIR/*/)

echo "将备份文件复制到MongoDB Pod..."
# 复制备份文件到MongoDB Pod
kubectl cp $BACKUP_DIR $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}'):/tmp/mongodb-backup

# 执行恢复操作
echo "执行数据库恢复..."
kubectl exec -it $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}') -- mongorestore --uri="mongodb://localhost:27017" --db=mpango-chat /tmp/mongodb-backup/mpango-chat

# 清理临时文件
echo "清理临时文件..."
kubectl exec -it $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}') -- rm -rf /tmp/mongodb-backup
rm -rf $TEMP_DIR

# 记录恢复日志
echo "恢复完成: $(date) - 从备份文件: $BACKUP_FILE" >> $(dirname $BACKUP_FILE)/restore.log

echo "数据库恢复完成！"

echo "\n验证数据库状态:"
kubectl exec -it $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}') -- mongo --eval "db.stats()" mongodb://localhost:27017/mpango-chat