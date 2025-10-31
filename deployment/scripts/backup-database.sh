#!/bin/bash

# MongoDB数据库备份脚本
# 使用方法: ./backup-database.sh [备份目录] [保留天数]

# 配置变量
BACKUP_DIR=${1:-"/backup/mongodb"}
RETENTION_DAYS=${2:-7}
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKUP_FILE="mpango-chat_$TIMESTAMP.tar.gz"

# 确保备份目录存在
mkdir -p $BACKUP_DIR

echo "开始备份数据库..."

# 使用kubectl连接到MongoDB Pod并执行备份
kubectl exec -it $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}') -- mongodump --uri="mongodb://localhost:27017/mpango-chat" --out=/tmp/mongodb-backup

# 复制备份文件到本地
kubectl cp $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}'):/tmp/mongodb-backup $BACKUP_DIR/$TIMESTAMP

# 压缩备份文件
tar -czf $BACKUP_DIR/$BACKUP_FILE -C $BACKUP_DIR $TIMESTAMP

# 清理临时文件
kubectl exec -it $(kubectl get pods -l app=mongodb -o jsonpath='{.items[0].metadata.name}') -- rm -rf /tmp/mongodb-backup
rm -rf $BACKUP_DIR/$TIMESTAMP

# 删除超过保留天数的备份文件
echo "清理过期备份..."
find $BACKUP_DIR -name "mpango-chat_*.tar.gz" -type f -mtime +$RETENTION_DAYS -delete

# 上传备份到远程存储（可选）
# aws s3 cp $BACKUP_DIR/$BACKUP_FILE s3://your-backup-bucket/mpango-chat/

# 记录备份日志
echo "备份完成: $(date) - 备份文件: $BACKUP_DIR/$BACKUP_FILE" >> $BACKUP_DIR/backup.log

echo "备份完成！备份文件: $BACKUP_DIR/$BACKUP_FILE"

# 打印当前备份文件列表
echo "\n当前备份文件列表:"
ls -lh $BACKUP_DIR/*.tar.gz | sort -k6,7