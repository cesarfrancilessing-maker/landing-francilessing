# landing-francilessing

Landing page profesional de **Francilessing Corp**, pensada para presentar proyectos y postular a programas de créditos (OpenHands, Codex for OSS, etc.). Sitio estático sin build, desplegable en AWS S3 + CloudFront.

## Estructura del repo

```
.
├── README.md               ← este archivo
├── site/                   ← todo lo que se publica
│   ├── index.html          ← landing (6 secciones)
│   ├── apply-kit.html      ← apply kit versión web
│   ├── apply-kit.md        ← apply kit versión Markdown
│   ├── robots.txt
│   ├── sitemap.xml
│   └── assets/
│       ├── style.css
│       ├── main.js         ← solo menú mobile + año del footer
│       └── og-cover.png    ← imagen Open Graph (generada)
├── scripts/
│   ├── deploy.sh           ← deploy idempotente a S3 (+ invalidación CloudFront)
│   ├── verify_site.py      ← verifica assets, peso ≤ 500 KB y tags balanceados
│   └── make_og_image.py    ← regenera og-cover.png sin dependencias
└── docs/
    └── AWS-CHECKLIST.md    ← checklist de deploy y control de costos
```

## Ver el sitio local

```sh
python3 -m http.server 8099 --directory site
# abrir http://127.0.0.1:8099/
```

Verificación automática (assets locales, peso, tags):

```sh
python3 scripts/verify_site.py
```

## Deploy a AWS (S3 + CloudFront con OAC)

Requisitos: AWS CLI v2 configurado (`aws configure` o `AWS_PROFILE`), permisos para S3 y CloudFront. **Nunca** hardcodear credenciales.

### 1. Bucket + subida (una sola corrida, idempotente)

```sh
export BUCKET_NAME=francilessing-landing   # nombre globalmente único
export AWS_REGION=us-east-2
./scripts/deploy.sh --dry-run              # revisar qué haría
./scripts/deploy.sh                        # crea bucket, bloquea acceso público, sube site/
```

### 2. Origin Access Control (OAC)

```sh
aws cloudfront create-origin-access-control \
  --origin-access-control-config '{
    "Name": "francilessing-landing-oac",
    "Description": "OAC landing",
    "SigningProtocol": "sigv4",
    "SigningBehavior": "always",
    "OriginAccessControlOriginType": "s3"
  }'
# anotar el Id devuelto (ej. E1ABCDEFG2HIJK)
```

### 3. Distribución CloudFront

Guardar como `distribution.json` (reemplazar `BUCKET_NAME` y `OAC_ID`; el bucket usa el endpoint regional):

```json
{
  "CallerReference": "francilessing-landing-v1",
  "Comment": "Landing Francilessing Corp",
  "Enabled": true,
  "DefaultRootObject": "index.html",
  "Origins": {
    "Quantity": 1,
    "Items": [
      {
        "Id": "s3-landing",
        "DomainName": "BUCKET_NAME.s3.us-east-2.amazonaws.com",
        "OriginAccessControlId": "OAC_ID",
        "S3OriginConfig": { "OriginAccessIdentity": "" }
      }
    ]
  },
  "DefaultCacheBehavior": {
    "TargetOriginId": "s3-landing",
    "ViewerProtocolPolicy": "redirect-to-https",
    "AllowedMethods": { "Quantity": 2, "Items": ["GET", "HEAD"] },
    "CachePolicyId": "658327ea-f89d-4fab-a63d-7e88639e58f6",
    "Compress": true
  },
  "CustomErrorResponses": {
    "Quantity": 1,
    "Items": [
      {
        "ErrorCode": 404,
        "ResponsePagePath": "/index.html",
        "ResponseCode": "404",
        "ErrorCachingMinTTL": 60
      }
    ]
  },
  "PriceClass": "PriceClass_100",
  "ViewerCertificate": { "CloudFrontDefaultCertificate": true }
}
```

`CachePolicyId 658327ea-…` es la policy administrada **CachingOptimized**. `PriceClass_100` (NA + Europa) es la más barata.

```sh
aws cloudfront create-distribution --distribution-config file://distribution.json
# anotar Distribution.Id (ej. E1234ABCD56789) y DomainName (dxxxx.cloudfront.net)
```

Alternativa a `CustomErrorResponses`: una **CloudFront Function** (viewer-request) que reescribe URIs sin extensión a `/index.html` — no hace falta para este sitio de dos páginas.

### 4. Bucket policy: solo CloudFront puede leer

Guardar como `bucket-policy.json` (reemplazar `BUCKET_NAME`, `ACCOUNT_ID` y `DISTRIBUTION_ID`):

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "AllowCloudFrontServicePrincipalReadOnly",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::BUCKET_NAME/*",
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::ACCOUNT_ID:distribution/DISTRIBUTION_ID"
        }
      }
    }
  ]
}
```

```sh
aws s3api put-bucket-policy --bucket "$BUCKET_NAME" --policy file://bucket-policy.json
```

### 5. Deploy siguientes (contenido)

```sh
export DISTRIBUTION_ID=E1234ABCD56789
./scripts/deploy.sh    # sync + invalidación /* automática
```

## Dominio propio más adelante (sin rehacer nada)

1. **Certificado ACM en us-east-1** (obligatorio para CloudFront, sin importar la región del bucket):
   ```sh
   aws acm request-certificate --region us-east-1 \
     --domain-name tudominio.com --validation-method DNS
   ```
   Agregar el CNAME de validación que devuelve ACM en tu DNS y esperar `ISSUED`.
2. **Agregar el alias a la distribución**: `aws cloudfront get-distribution-config --id $DISTRIBUTION_ID` → editar `Aliases` (`tudominio.com`) y `ViewerCertificate` (`ACMCertificateArn`, `SSLSupportMethod: sni-only`) → `aws cloudfront update-distribution --id $DISTRIBUTION_ID --distribution-config file://… --if-match <ETag>`.
3. **DNS**: CNAME `tudominio.com → dxxxx.cloudfront.net` (o registro A/AAAA alias si el DNS es Route 53).
4. **Reemplazar placeholders** `https://example.com` en `site/index.html` (canonical, og:url, og:image), `site/apply-kit.html`, `site/robots.txt` y `site/sitemap.xml` por el dominio real, y volver a correr `./scripts/deploy.sh`.

Nada del sitio se rehace: solo cambia configuración de la distribución y los placeholders.

## Notas

- `og-cover.png` se regenera con `python3 scripts/make_og_image.py` (stdlib, sin dependencias).
- Peso total del sitio ≤ 500 KB; sin CDN externos, fuentes del sistema.
- Checklist completo de deploy y costos: `docs/AWS-CHECKLIST.md`.