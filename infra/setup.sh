#!/usr/bin/env bash
# Idempotent Google Cloud infrastructure bootstrap for Oculus (hard cap: $5/mo).
# Usage: PROJECT_ID=<YOUR_PROJECT_ID> REGION=asia-south1 BILLING_ACCOUNT=<YOUR_BILLING_ACCOUNT> ./infra/setup.sh
set -euo pipefail

: "${PROJECT_ID:?Set PROJECT_ID}"
REGION="${REGION:-asia-south1}"
: "${BILLING_ACCOUNT:?Set BILLING_ACCOUNT}"
AR_REPO="${AR_REPO:-oculus}"
RUNNER_SA_NAME="oculus-runner"
RUNNER_SA_EMAIL="${RUNNER_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
BUILDER_SA_NAME="oculus-builder"
BUILDER_SA_EMAIL="${BUILDER_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

echo "==> [1/6] Enabling required Google Cloud APIs on ${PROJECT_ID}"
# Enable Cloud Run, Cloud Build, Artifact Registry, Secret Manager, Logging, Monitoring, and Budgets APIs
gcloud services enable \
  run.googleapis.com \
  cloudbuild.googleapis.com \
  artifactregistry.googleapis.com \
  secretmanager.googleapis.com \
  logging.googleapis.com \
  monitoring.googleapis.com \
  billingbudgets.googleapis.com \
  --project="${PROJECT_ID}"

echo "==> [2/6] Creating dedicated least-privilege service accounts"
# Create dedicated runtime service account for Cloud Run (never uses default compute SA)
gcloud iam service-accounts describe "${RUNNER_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "${RUNNER_SA_NAME}" \
    --display-name="Oculus Cloud Run Runtime SA" \
    --project="${PROJECT_ID}"

# Grant runtime SA only logWriter (secrets are bound per-secret below)
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUNNER_SA_EMAIL}" \
  --role="roles/logging.logWriter" \
  --condition=None >/dev/null

# Create dedicated Cloud Build service account for CI/CD deploys
gcloud iam service-accounts describe "${BUILDER_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud iam service-accounts create "${BUILDER_SA_NAME}" \
    --display-name="Oculus Cloud Build CI/CD SA" \
    --project="${PROJECT_ID}"

for role in roles/artifactregistry.writer roles/logging.logWriter roles/run.developer; do
  gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
    --member="serviceAccount:${BUILDER_SA_EMAIL}" \
    --role="${role}" \
    --condition=None >/dev/null
done

# Allow builder SA to attach the runtime SA when deploying Cloud Run
gcloud iam service-accounts add-iam-policy-binding "${RUNNER_SA_EMAIL}" \
  --member="serviceAccount:${BUILDER_SA_EMAIL}" \
  --role="roles/iam.serviceAccountUser" \
  --project="${PROJECT_ID}" >/dev/null

echo "==> [3/6] Creating Artifact Registry Docker repository (${REGION}/${AR_REPO})"
# Create regional Docker repo in Mumbai (asia-south1)
gcloud artifacts repositories describe "${AR_REPO}" \
  --location="${REGION}" \
  --project="${PROJECT_ID}" >/dev/null 2>&1 || \
  gcloud artifacts repositories create "${AR_REPO}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="Oculus container images" \
    --project="${PROJECT_ID}"

echo "==> [4/6] Creating Secret Manager secrets and per-secret IAM bindings"
# Create secrets for Gemini API key and Neon Postgres pooled/unpooled URLs
for secret_name in oculus-gemini-api-key oculus-database-url oculus-database-url-unpooled; do
  gcloud secrets describe "${secret_name}" --project="${PROJECT_ID}" >/dev/null 2>&1 || \
    gcloud secrets create "${secret_name}" \
      --replication-policy="automatic" \
      --project="${PROJECT_ID}"

  # Least privilege: bind secretAccessor ONLY to the specific secret
  gcloud secrets add-iam-policy-binding "${secret_name}" \
    --member="serviceAccount:${RUNNER_SA_EMAIL}" \
    --role="roles/secretmanager.secretAccessor" \
    --project="${PROJECT_ID}" >/dev/null
done

echo "==> [5/6] Configuring 50 INR budget alert (10%, 20%, 50%, 100%)"
BUDGET_AMOUNT="${BUDGET_AMOUNT:-50INR}"
PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format='value(projectNumber)')"
EXISTING_BUDGET="$(gcloud billing budgets list --billing-account="${BILLING_ACCOUNT}" --format='value(displayName)' | grep -x 'oculus-50inr-cap' || true)"
if [[ -z "${EXISTING_BUDGET}" ]]; then
  gcloud billing budgets create \
    --billing-account="${BILLING_ACCOUNT}" \
    --display-name="oculus-50inr-cap" \
    --budget-amount="${BUDGET_AMOUNT}" \
    --filter-projects="projects/${PROJECT_NUMBER}" \
    --threshold-rule=percent=0.1 \
    --threshold-rule=percent=0.2 \
    --threshold-rule=percent=0.5 \
    --threshold-rule=percent=1.0
else
  echo "Budget alert 'oculus-50inr-cap' already exists; skipping."
fi

echo "==> [6/6] Bootstrap complete for ${PROJECT_ID} (${REGION})."
echo "Next: add secret versions (gcloud secrets versions add ...) and run Cloud Build / Cloud Run deploy."
