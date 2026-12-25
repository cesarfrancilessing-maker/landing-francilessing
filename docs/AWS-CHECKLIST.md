# AWS Checklist — deploy landing Francilessing Corp

Objetivo: sitio público en S3 + CloudFront (OAC), costo **≤ US$1/mes**.
No crear recursos hasta tener el visto bueno del líder.

## Antes de desplegar

- [ ] AWS CLI v2 configurado y perfil correcto: `aws sts get-caller-identity`
- [ ] Región definida (`AWS_REGION`, sugerida us-east-2) y `BUCKET_NAME` globalmente único
- [ ] `python3 scripts/verify_site.py` → exit 0 (assets, peso ≤ 500 KB, tags)
- [ ] `bash -n scripts/deploy.sh` → exit 0
- [ ] Placeholders revisados: si ya hay dominio, reemplazar `https://example.com` en index.html, apply-kit.html, robots.txt y sitemap.xml
- [ ] `./scripts/deploy.sh --dry-run` revisado (no ejecuta nada)

## Deploy

- [ ] `./scripts/deploy.sh` → bucket creado (o existente), acceso público bloqueado, `site/` sincronizado
- [ ] OAC creado: `aws cloudfront create-origin-access-control …` (ver README)
- [ ] Distribución creada con `DefaultRootObject: index.html`, `redirect-to-https`, `PriceClass_100`, CachingOptimized
- [ ] Bucket policy aplicada: solo `cloudfront.amazonaws.com` con `AWS:SourceArn` de ESTA distribución
- [ ] `aws s3api get-public-access-block --bucket $BUCKET_NAME` → los 4 bloques en `true`

## Verificación post-deploy

- [ ] Esperar estado `Deployed`: `aws cloudfront get-distribution --id $DISTRIBUTION_ID | grep -m1 Status`
- [ ] `curl -sI https://<dxxxx>.cloudfront.net/` → `HTTP/2 200`
- [ ] `curl -sI https://<dxxxx>.cloudfront.net/apply-kit.html` → `200`
- [ ] `curl -sI https://<dxxxx>.cloudfront.net/assets/style.css` → `200`
- [ ] Acceso directo al bucket S3 denegado (403): `curl -sI https://$BUCKET_NAME.s3.$AWS_REGION.amazonaws.com/index.html`
- [ ] HTTP redirige a HTTPS: `curl -sI http://<dxxxx>.cloudfront.net/` → `301`
- [ ] Cambios futuros: `DISTRIBUTION_ID=… ./scripts/deploy.sh` invalida `/*`

## Costo ≤ US$1/mes

Expectativa real: sitio < 500 KB, tráfico bajo.
- S3: ~0,0005 GB almacenados → prácticamente US$0,00.
- CloudFront: capa gratuita perpetua de 1 TB de salida y 10 M requests/mes → US$0,00 para una landing.
- Invalidaciones: primeras 1.000 paths/mes gratis (este deploy invalida `/*` = 1 path).
- ACM: certificados públicos gratis. Sin Route 53 hasta comprar dominio (US$0,50/zona/mes si se agrega).

Verificación con Cost Explorer (a las 24–48 h del deploy y luego mensual):

```sh
aws ce get-cost-and-usage \
  --time-period Start=$(date -v-1m +%Y-%m-01),End=$(date +%Y-%m-%d) \
  --granularity MONTHLY \
  --metrics "UnblendedCost" \
  --group-by Type=DIMENSION,Key=SERVICE \
  --filter '{"Dimensions":{"Key":"SERVICE","Values":["Amazon Simple Storage Service","Amazon CloudFront"]}}'
```

(En Linux: `date -d "$(date +%Y-%m-01) -1 month" +%Y-%m-%d` en lugar de `date -v`.)

- [ ] Consola: Billing → Cost Explorer → agrupar por Servicio, filtrar S3 + CloudFront → total del mes ≤ US$1
- [ ] (Opcional) Budget de alerta: `aws budgets create-budget` con límite US$1 y notificación por email al 80 %
- [ ] Si aparece costo inesperado: revisar requests/transferencia en CloudFront (posible scraping) y activar rate limiting básico

## Dominio propio (más adelante)

- [ ] ACM en **us-east-1** emitido (`ISSUED`) con validación DNS
- [ ] Alias + certificado agregados a la distribución (`update-distribution` con `--if-match`)
- [ ] CNAME (o alias Route 53) apuntando a la distribución
- [ ] Placeholders `example.com` reemplazados y redeploy con invalidación