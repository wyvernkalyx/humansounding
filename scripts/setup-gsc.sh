#!/usr/bin/env bash
# Use a dedicated Google Cloud project you control, in Google Cloud Shell.
set -euo pipefail
project="${1:?Pass the Google Cloud project ID}"
[[ "$project" =~ ^[a-z][a-z0-9-]{4,28}[a-z0-9]$ ]] || exit 2
gc() { gcloud --project="$project" "$@"; }
number=$(gc projects describe "$project" --format='value(projectNumber)')
[[ "$number" =~ ^[0-9]+$ ]] || exit 2
gc services enable searchconsole.googleapis.com sheets.googleapis.com iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com
account="hs-gsc-reader@$project.iam.gserviceaccount.com"
pool="hs-weekly-1330078754"
gc iam service-accounts describe "$account" >/dev/null 2>&1 ||
  gc iam service-accounts create hs-gsc-reader --display-name="HumanSounding weekly report"
pools() { gc iam workload-identity-pools "$@"; }
pools describe "$pool" --location=global >/dev/null 2>&1 ||
  pools create "$pool" --location=global --display-name="HumanSounding weekly"
condition="assertion.repository_id=='1330078754' && assertion.repository_owner_id=='149820111' && assertion.ref=='refs/heads/main' && assertion.workflow_ref=='wyvernkalyx/humansounding/.github/workflows/weekly-refresh.yml@refs/heads/main' && assertion.event_name in ['schedule','workflow_dispatch']"
options=(--location=global --workload-identity-pool="$pool")
if pools providers describe github "${options[@]}" >/dev/null 2>&1; then
  [[ "$(pools providers describe github "${options[@]}" --format='value(attributeCondition)')" == "$condition" ]] || { echo "Review existing provider first."; exit 1; }
else
  pools providers create-oidc github "${options[@]}" \
    --issuer-uri=https://token.actions.githubusercontent.com \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository_id=assertion.repository_id" \
    --attribute-condition="$condition"
fi
root="projects/$number/locations/global/workloadIdentityPools/$pool"
gc iam service-accounts add-iam-policy-binding "$account" \
  --member="principalSet://iam.googleapis.com/$root/attribute.repository_id/1330078754" \
  --role=roles/iam.workloadIdentityUser --quiet >/dev/null
printf 'GSC_SERVICE_ACCOUNT=%s\nGSC_PROVIDER=%s/providers/github\n' "$account" "$root"
