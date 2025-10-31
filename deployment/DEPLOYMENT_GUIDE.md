# MPANGO Chat SDK 部署配置指南

本指南详细介绍了如何将 MPANGO Chat SDK 系统部署到 GitHub 私有仓库，并通过 Kubernetes 进行生产环境部署。

## 目录结构

```
deployment/
├── docker/              # Docker相关配置
├── kubernetes/          # Kubernetes部署配置
│   ├── base/            # 基础配置
│   ├── overlays/        # 环境特定覆盖配置
│   └── helm/            # Helm Chart配置
├── ci-cd/               # CI/CD流水线配置
├── monitoring/          # 监控和告警配置
├── logging/             # 日志管理配置
└── scripts/             # 运维脚本
```

## 1. GitHub 私有仓库设置

### 1.1 创建私有仓库

1. 登录 GitHub，创建一个新的私有仓库，例如 `mpango-chat-sdk`
2. 复制仓库URL：`https://github.com/your-username/mpango-chat-sdk.git`

### 1.2 本地代码初始化

```bash
# 初始化Git仓库
git init

# 添加远程仓库
git remote add origin https://github.com/your-username/mpango-chat-sdk.git

# 添加所有文件
git add .

# 初始提交
git commit -m "Initial commit: MPANGO Chat SDK complete system"

# 推送到远程仓库
git push -u origin main
```

## 2. CI/CD 配置

### 2.1 设置 GitHub Secrets

在 GitHub 仓库的 Settings > Secrets and variables > Actions 中添加以下密钥：

- `GITHUB_TOKEN`: GitHub Actions 自动提供
- `KUBECONFIG`: Kubernetes 配置文件内容，用于部署
- `DOCKER_HUB_USERNAME`: Docker Hub 用户名
- `DOCKER_HUB_TOKEN`: Docker Hub 访问令牌
- `REGISTRY_USERNAME`: 容器注册表用户名
- `REGISTRY_PASSWORD`: 容器注册表密码

### 2.2 GitHub Actions 工作流

GitHub Actions 配置文件位于 `.github/workflows/main.yml`，会在推送到 `main` 或 `develop` 分支时自动执行以下操作：

1. 运行测试
2. 构建并推送 Docker 镜像到 GitHub Container Registry
3. 部署到 Kubernetes 集群

## 3. Kubernetes 部署

### 3.1 环境配置

系统支持多个环境的部署，使用 Kustomize 进行配置管理：

- **开发环境**: `deployment/kubernetes/overlays/development/`
- **生产环境**: `deployment/kubernetes/overlays/production/`

### 3.2 部署命令

#### 开发环境部署

```bash
cd deployment/kubernetes/overlays/development
kubectl apply -k .
```

#### 生产环境部署

```bash
cd deployment/kubernetes/overlays/production
kubectl apply -k .
```

### 3.3 使用 Helm 部署

```bash
# 添加Helm仓库
helm repo add bitnami https://charts.bitnami.com/bitnami

# 更新Helm仓库
helm repo update

# 安装应用
helm install mpango-chat ./deployment/kubernetes/helm/mpango-chat -f ./deployment/kubernetes/helm/mpango-chat/values.yaml
```

## 4. Docker Compose 开发环境

对于本地开发，可以使用 Docker Compose 快速启动整个系统：

```bash
docker-compose up -d
```

服务访问地址：
- API服务: http://localhost:3000
- WebSocket服务: http://localhost:4000
- 管理后台: http://localhost:5000
- MongoDB: localhost:27017
- Redis: localhost:6379

## 5. 监控与告警

### 5.1 Prometheus 监控

Prometheus 配置文件位于 `deployment/monitoring/prometheus/prometheus.yaml`，主要监控：

- API服务和WebSocket服务的性能指标
- 资源使用率（CPU、内存）
- 请求响应时间
- 错误率

### 5.2 Alertmanager 告警

告警规则配置在 `deployment/monitoring/prometheus/alert-rules.yaml`，告警通知配置在 `deployment/monitoring/alertmanager/alertmanager.yaml`。

支持的告警通知渠道：
- 电子邮件
- Slack

## 6. 日志管理

系统使用 ELK (Elasticsearch, Logstash, Kibana) 栈进行日志管理：

- Fluentd 配置位于 `deployment/logging/fluentd/fluent.conf`
- 日志自动收集并按服务分类存储到 Elasticsearch
- 可通过 Kibana 界面查询和分析日志

## 7. 数据备份与恢复

### 7.1 数据库备份

使用提供的备份脚本定期备份 MongoDB 数据库：

```bash
# 设置执行权限
chmod +x deployment/scripts/backup-database.sh

# 执行备份（默认保留7天）
./deployment/scripts/backup-database.sh /path/to/backup/dir 7
```

可以添加到 crontab 定时执行：

```bash
# 每天凌晨2点执行备份
0 2 * * * /path/to/mpango-chat-sdk/deployment/scripts/backup-database.sh /path/to/backup/dir 7 >> /path/to/backup/dir/cron.log 2>&1
```

### 7.2 数据库恢复

当需要恢复数据库时使用恢复脚本：

```bash
# 执行恢复
./deployment/scripts/restore-database.sh /path/to/backup/file.tar.gz
```

## 8. 系统维护

### 8.1 健康检查

使用健康检查脚本监控系统状态：

```bash
# 设置执行权限
chmod +x deployment/scripts/health-check.sh

# 检查开发环境
./deployment/scripts/health-check.sh dev

# 检查生产环境
./deployment/scripts/health-check.sh prod
```

### 8.2 常见问题排查

1. **Pod 启动失败**
   ```bash
   kubectl describe pod <pod-name>
   kubectl logs <pod-name>
   ```

2. **服务不可访问**
   ```bash
   kubectl get svc
   kubectl get ing
   ```

3. **数据库连接问题**
   ```bash
   kubectl exec -it <mongodb-pod> -- mongo --eval "db.stats()" mongodb://localhost:27017/mpango-chat
   ```

## 9. 安全最佳实践

1. **密钥管理**
   - 使用 Kubernetes Secrets 存储敏感信息
   - 定期轮换密钥和证书
   - 不在代码仓库中存储明文密钥

2. **网络安全**
   - 配置网络策略限制 Pod 间通信
   - 使用 TLS 加密所有外部通信
   - 配置合适的防火墙规则

3. **容器安全**
   - 使用非 root 用户运行容器
   - 定期更新基础镜像
   - 扫描容器镜像中的漏洞

## 10. 性能优化

1. **资源配置**
   - 根据实际负载调整资源限制和请求
   - 使用 HorizontalPodAutoscaler 自动扩缩容

2. **缓存策略**
   - 优化 Redis 缓存配置
   - 合理设置缓存过期时间

3. **数据库优化**
   - 创建适当的索引
   - 定期清理过期数据

## 11. 多环境部署策略

1. **开发环境**
   - 使用 Docker Compose 快速启动
   - 资源配置较低，适合开发测试

2. **测试环境**
   - 配置与生产环境相似，但规模较小
   - 用于集成测试和预发布验证

3. **生产环境**
   - 高可用配置，多副本
   - 自动扩缩容和完善的监控告警

## 12. 升级指南

1. **代码更新**
   ```bash
   git pull origin main
   ```

2. **更新容器镜像**
   ```bash
   # 使用新镜像更新部署
   kubectl set image deployment/mpango-api mpango-api=ghcr.io/your-username/mpango-api:new-version
   kubectl set image deployment/mpango-websocket mpango-websocket=ghcr.io/your-username/mpango-websocket:new-version
   kubectl set image deployment/mpango-admin-panel mpango-admin-panel=ghcr.io/your-username/mpango-admin-panel:new-version
   ```

3. **使用 Helm 更新**
   ```bash
   helm upgrade mpango-chat ./deployment/kubernetes/helm/mpango-chat -f ./deployment/kubernetes/helm/mpango-chat/values.yaml
   ```

## 13. 故障恢复

1. **服务恢复**
   ```bash
   # 重启服务
   kubectl rollout restart deployment/mpango-api
   kubectl rollout restart deployment/mpango-websocket
   ```

2. **回滚操作**
   ```bash
   # 回滚到上一个版本
   kubectl rollout undo deployment/mpango-api
   ```

3. **灾难恢复**
   - 使用备份数据恢复数据库
   - 重新部署受影响的服务

---

本部署指南提供了 MPANGO Chat SDK 系统的完整部署流程。根据实际环境需求，可能需要调整相应的配置参数。