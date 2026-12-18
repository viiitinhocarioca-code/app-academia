param(
  [int]$RetentionDays = 14,
  [string]$ContainerName = "app-academia-db",
  [string]$PostgresUser = $(if ($env:POSTGRES_USER) { $env:POSTGRES_USER } else { "academia" }),
  [string]$PostgresDb = $(if ($env:POSTGRES_DB) { $env:POSTGRES_DB } else { "app_academia" })
)

$ErrorActionPreference = "Stop"
$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$BackupDir = Join-Path $RepoRoot "backups"
New-Item -ItemType Directory -Force -Path $BackupDir | Out-Null

$Timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$FileName = "${PostgresDb}_${Timestamp}.dump"
$OutFile = Join-Path $BackupDir $FileName

$RunningContainer = docker ps --filter "name=^/$ContainerName$" --filter "status=running" --format "{{.Names}}" 2>$null

if ($RunningContainer -eq $ContainerName) {
  $TmpPath = "/tmp/$FileName"
  docker exec $ContainerName pg_dump -U $PostgresUser -d $PostgresDb --format=custom --no-owner --no-acl -f $TmpPath
  if ($LASTEXITCODE -ne 0) { throw "Falha ao executar pg_dump dentro do container $ContainerName." }

  docker cp "${ContainerName}:${TmpPath}" $OutFile
  if ($LASTEXITCODE -ne 0) { throw "Falha ao copiar backup $TmpPath para $OutFile." }

  docker exec $ContainerName rm -f $TmpPath | Out-Null
} elseif ($env:DATABASE_URL) {
  pg_dump "$env:DATABASE_URL" --format=custom --no-owner --no-acl -f $OutFile
  if ($LASTEXITCODE -ne 0) { throw "Falha ao executar pg_dump local usando DATABASE_URL." }
} else {
  throw "Container '$ContainerName' não está em execução e DATABASE_URL não está definida."
}

$FileInfo = Get-Item $OutFile
if (-not $FileInfo -or $FileInfo.Length -le 0) {
  throw "Arquivo de backup inválido ou vazio: $OutFile"
}

$Cutoff = (Get-Date).AddDays(-$RetentionDays)
$Removed = 0
Get-ChildItem -Path $BackupDir -Filter "*.dump" | Where-Object { $_.LastWriteTime -lt $Cutoff } | ForEach-Object {
  Remove-Item $_.FullName -Force
  $Removed++
}

Write-Output ("Backup criado: {0} ({1} bytes) | Removidos (> {2} dias): {3}" -f $OutFile, $FileInfo.Length, $RetentionDays, $Removed)
