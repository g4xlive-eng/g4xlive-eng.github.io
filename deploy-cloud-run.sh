#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# ICMF Google Workbench v4.0 — Google Cloud Run + Cloud Scheduler 一键部署脚本
# 用法：
#   export GCP_PROJECT_ID="你的GCP项目ID"
#   export ICMF_PATROL_TOKEN="$(openssl rand -hex 24)"
#   ./deploy-cloud-run.sh
# ==============================================================================

PROJECT_ID="${GCP_PROJECT_ID:-$(gcloud config get-value project 2>/dev/null)}"
REGION="${GCP_REGION:-us-central1}"
SERVICE_NAME="${SERVICE_NAME:-icmf-workbench}"
BUCKET_NAME="${GCS_DATA_BUCKET:-${PROJECT_ID}-icmf-sqlite-data}"
PATROL_TOKEN="${ICMF_PATROL_TOKEN:-change-me-patrol-token}"

if [[ -z "${PROJECT_ID}" ]]; then
  echo "请先设置 GCP_PROJECT_ID 环境变量，例如: export GCP_PROJECT_ID=my-gcp-project"
  exit 1
fi

echo "==> [1/4] 启用所需 Google Cloud API (Cloud Run, Cloud Build, Cloud Scheduler, Storage)..."
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  cloudscheduler.googleapis.com \
  storage.googleapis.com \
  --project="${PROJECT_ID}"

echo "==> [2/4] 创建/核验持久化 Cloud Storage 存储桶 (${BUCKET_NAME}) 挂载 SQLite 数据目录..."
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${BUCKET_NAME}" \
    --project="${PROJECT_ID}" \
    --location="${REGION}" \
    --uniform-bucket-level-access
fi

echo "==> [3/4] 构建并部署服务至 Google Cloud Run (${SERVICE_NAME})..."
gcloud run deploy "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --source=. \
  --execution-environment=gen2 \
  --memory=512Mi \
  --cpu=1 \
  --min-instances=0 \
  --max-instances=1 \
  --allow-unauthenticated \
  --add-volume="name=icmf-data,type=cloud-storage,bucket=${BUCKET_NAME}" \
  --add-volume-mount="volume=icmf-data,mount-path=/data" \
  --set-env-vars="ICMF_DB_PATH=/data/icmf-google.sqlite,ICMF_PATROL_TOKEN=${PATROL_TOKEN},GOOGLE_CHAT_WEBHOOK_URL=${GOOGLE_CHAT_WEBHOOK_URL:-},WECOM_WEBHOOK_URL=${WECOM_WEBHOOK_URL:-},PUSHPLUS_TOKEN=${PUSHPLUS_TOKEN:-},SERVERCHAN_SENDKEY=${SERVERCHAN_SENDKEY:-},GEMINI_API_KEY=${GEMINI_API_KEY:-}"

SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" --project="${PROJECT_ID}" --region="${REGION}" --format='value(status.url)')"
echo "    服务地址: ${SERVICE_URL}"

echo "==> [4/4] 配置 Google Cloud Scheduler 美股自动巡检与盘前简报推送..."
# 任务 A：美股工作日每 15 分钟自动巡检 SEC 8-K / 国会法案 / BIS 规则 / FRED 宏观并推送新 4/5 星预警
gcloud scheduler jobs create http "${SERVICE_NAME}-patrol-15m" \
  --project="${PROJECT_ID}" \
  --location="${REGION}" \
  --schedule="*/15 * * * 1-5" \
  --time-zone="America/New_York" \
  --uri="${SERVICE_URL}/api/alerts/patrol" \
  --http-method=POST \
  --headers="Content-Type=application/json,Authorization=Bearer ${PATROL_TOKEN}" \
  --message-body='{"force":false,"refreshTemperature":true,"temperatureScope":"priority"}' \
  --attempt-deadline=120s \
  || gcloud scheduler jobs update http "${SERVICE_NAME}-patrol-15m" \
    --project="${PROJECT_ID}" \
    --location="${REGION}" \
    --schedule="*/15 * * * 1-5" \
    --time-zone="America/New_York" \
    --uri="${SERVICE_URL}/api/alerts/patrol" \
    --http-method=POST \
    --update-headers="Content-Type=application/json,Authorization=Bearer ${PATROL_TOKEN}" \
    --message-body='{"force":false,"refreshTemperature":true,"temperatureScope":"priority"}'

# 任务 B：美股每个交易日盘前 08:35 ET 自动生成并推送《ICMF 盘前简报》
gcloud scheduler jobs create http "${SERVICE_NAME}-premarket-briefing" \
  --project="${PROJECT_ID}" \
  --location="${REGION}" \
  --schedule="35 8 * * 1-5" \
  --time-zone="America/New_York" \
  --uri="${SERVICE_URL}/api/briefing/push" \
  --http-method=POST \
  --headers="Content-Type=application/json,Authorization=Bearer ${PATROL_TOKEN}" \
  --message-body='{}' \
  --attempt-deadline=120s \
  || gcloud scheduler jobs update http "${SERVICE_NAME}-premarket-briefing" \
    --project="${PROJECT_ID}" \
    --location="${REGION}" \
    --schedule="35 8 * * 1-5" \
    --time-zone="America/New_York" \
    --uri="${SERVICE_URL}/api/briefing/push" \
    --http-method=POST \
    --update-headers="Content-Type=application/json,Authorization=Bearer ${PATROL_TOKEN}" \
    --message-body='{}'

echo "=============================================================================="
echo "✅ 部署完成！"
echo "🌐 工作台访问地址: ${SERVICE_URL}"
echo "🔔 首次打开后，可进入顶部「推送配置」核验 Google Chat / 微信推送测试卡片。"
echo "🔒 若需仅限你本人 Google 账号访问，可在 GCP Console -> Cloud Run -> Security 开启 Identity-Aware Proxy (IAP)，系统已原生支持 x-goog-authenticated-user-email 身份隔离。"
echo "=============================================================================="
