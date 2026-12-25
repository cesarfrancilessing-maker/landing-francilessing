#!/usr/bin/env bash
# Deploy idempotente de site/ a S3 + CloudFront.
# Sin credenciales hardcodeadas: usa el perfil/credenciales del entorno AWS.
#
# Variables de entorno:
#   BUCKET_NAME      (obligatoria) nombre del bucket S3
#   AWS_REGION       (opcional, default us-east-2)
#   DISTRIBUTION_ID  (opcional) si está, invalida la cache de CloudFront
#   SITE_DIR         (opcional, default <repo>/site)
#   AWS_PROFILE      (opcional, estándar del CLI AWS)
#
# Uso:
#   BUCKET_NAME=mi-bucket DISTRIBUTION_ID=E123ABC ./scripts/deploy.sh
#   BUCKET_NAME=mi-bucket ./scripts/deploy.sh --dry-run
set -euo pipefail

DRY_RUN=0
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h|--help) grep '^#' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) echo "Argumento desconocido: $arg (use --dry-run o --help)" >&2; exit 2 ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_DIR="${SITE_DIR:-$SCRIPT_DIR/../site}"
AWS_REGION="${AWS_REGION:-us-east-2}"
BUCKET_NAME="${BUCKET_NAME:-}"
DISTRIBUTION_ID="${DISTRIBUTION_ID:-}"

if [[ -z "$BUCKET_NAME" ]]; then
  echo "ERROR: definí BUCKET_NAME (ej. BUCKET_NAME=francilessing-landing)." >&2
  exit 2
fi
if [[ ! -f "$SITE_DIR/index.html" ]]; then
  echo "ERROR: no existe $SITE_DIR/index.html" >&2
  exit 2
fi

run() {
  if [[ "$DRY_RUN" == "1" ]]; then
    printf '[dry-run] %s\n' "$*"
  else
    "$@"
  fi
}

echo "== Deploy de $SITE_DIR → s3://$BUCKET_NAME (region $AWS_REGION) =="

# 1) Crear el bucket si no existe (idempotente).
if [[ "$DRY_RUN" == "1" ]]; then
  echo "[dry-run] aws s3api head-bucket --bucket $BUCKET_NAME || crear bucket"
fi
if [[ "$DRY_RUN" == "1" ]] || ! aws s3api head-bucket --bucket "$BUCKET_NAME" >/dev/null 2>&1; then
  if [[ "$AWS_REGION" == "us-east-1" ]]; then
    run aws s3api create-bucket --bucket "$BUCKET_NAME" --region "$AWS_REGION"
  else
    run aws s3api create-bucket --bucket "$BUCKET_NAME" --region "$AWS_REGION" \
      --create-bucket-configuration "LocationConstraint=$AWS_REGION"
  fi
fi

# 2) Bloquear todo acceso público (el acceso es solo vía CloudFront OAC).
run aws s3api put-public-access-block --bucket "$BUCKET_NAME" \
  --public-access-block-configuration \
  BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true

# 3) Subir el sitio (sync con --delete: el bucket queda idéntico a site/).
run aws s3 sync "$SITE_DIR" "s3://$BUCKET_NAME" --delete \
  --region "$AWS_REGION" \
  --cache-control "public, max-age=300"

# 4) Invalidar la cache de CloudFront si hay distribución.
if [[ -n "$DISTRIBUTION_ID" ]]; then
  run aws cloudfront create-invalidation \
    --distribution-id "$DISTRIBUTION_ID" --paths "/*"
else
  echo "AVISO: DISTRIBUTION_ID no definido; se omite la invalidación de CloudFront."
fi

echo "== Listo. Primera vez: creá la distribución CloudFront con OAC (ver README.md). =="