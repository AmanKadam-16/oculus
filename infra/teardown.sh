#!/usr/bin/env bash
# Clean teardown of Oculus Google Cloud resources to guarantee $0 ongoing spend.
# Usage: PROJECT_ID=<YOUR_PROJECT_ID> REGION=asia-south1 ./infra/teardown.sh
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-oculus}"
SERVICE_NAME="${SERVICE_NAME:-oculus}"
RUNNER_SA_EMAIL="oculus-runner@${PROJECT_ID}.iam.gserviceaccount.com"
BUILDER_SA_EMAIL="oculus-builder@${PROJECT_ID}.iam.gserviceaccount.com"

echo "==> Deleting Cloud Run service (${SERVICE_NAME} in ${REGION})"
gcloud run services delete "${SERVICE_NAME}" \
  --region="${REGION}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "==> Deleting Artifact Registry repository (${AR_REPO} in ${REGION})"
gcloud artifacts repositories delete "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" \
  --quiet || true

echo "==> Deleting Secret Manager secrets"
for secret_name in oculus-gemini-api-key oculus-database-url oculus-database-url-unpooled; do
  gcloud secrets delete "${secret_name}" \
    --project="${PROJECT_ID}" \
    --quiet || true
done

echo "==> Deleting dedicated service accounts"
gcloud iam service-accounts delete "${RUNNER_SA_EMAIL}" --project="${PROJECT_ID}" --quiet || true
gcloud iam service-accounts delete "${BUILDER_SA_EMAIL}" --project="${PROJECT_ID}" --quiet || true

echo "==> Teardown complete for ${PROJECT_ID}."
