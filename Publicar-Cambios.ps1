[CmdletBinding()]
param(
    [string]$Mensaje = 'Completar Lujoso: clientes, pedidos, diseno y Cloudflare',
    [string]$Rama = '',
    [switch]$DesplegarCloudflare,
    [switch]$ConfigurarAutenticacion,
    [switch]$ConfigurarTurnstile
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
$proyecto = $PSScriptRoot
function Ejecutar {
    param([string]$Programa, [string[]]$Argumentos)
    & $Programa @Argumentos
    if ($LASTEXITCODE -ne 0) { throw "Fallo: $Programa $($Argumentos[0]) (codigo $LASTEXITCODE)." }
}
function Wrangler {
    param([string[]]$Argumentos)
    Ejecutar 'node' (@('node_modules/wrangler/bin/wrangler.js') + $Argumentos)
}
function Guardar-Secreto {
    param([string]$Nombre)
    $seguro = Read-Host "Introduce $Nombre" -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($seguro)
    try {
        $valor = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        if ([string]::IsNullOrWhiteSpace($valor)) { throw "Falta $Nombre." }
        $valor | & node node_modules/wrangler/bin/wrangler.js secret put $Nombre
        if ($LASTEXITCODE -ne 0) { throw "No se pudo configurar $Nombre." }
    } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $valor = $null }
}
Push-Location -LiteralPath $proyecto
try {
    Ejecutar 'git' @('rev-parse','--is-inside-work-tree')
    if (-not $Rama) { $Rama = (& git branch --show-current).Trim() }
    if (-not $Rama) { throw 'No hay una rama activa.' }
    if ((& git branch --show-current).Trim() -ne $Rama) { throw "Cambia a la rama $Rama antes de ejecutar el archivo." }
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) { throw 'Instala Node.js LTS.' }
    if (-not (Test-Path -LiteralPath 'node_modules/wrangler/bin/wrangler.js')) { Ejecutar 'npm.cmd' @('ci') }
    Ejecutar 'npm.cmd' @('test')
    $configurarProveedor = $false
    if ($DesplegarCloudflare) {
        Wrangler @('login')
        $config = Get-Content -LiteralPath 'wrangler.jsonc' -Raw | ConvertFrom-Json
        $db = $config.d1_databases[0]
        if ($db.database_id -eq '00000000-0000-0000-0000-000000000000') {
            $id = Read-Host 'ID de tu base D1 de Lujoso (Cloudflare > D1)'
            $parsed = [Guid]::Empty
            if (-not [Guid]::TryParse($id,[ref]$parsed)) { throw 'El identificador de D1 no es valido.' }
            $db.database_id = $id
            $nombre = Read-Host "Nombre de la base D1 [$($db.database_name)]"
            if ($nombre) { $db.database_name = $nombre }
        }
        $configurarProveedor = $ConfigurarAutenticacion -or -not $config.vars.PSObject.Properties['SUPABASE_URL']
        if ($configurarProveedor) {
            $urlAuth = (Read-Host 'URL HTTPS de tu proyecto Supabase').TrimEnd('/')
            if ($urlAuth -notmatch '^https://[a-zA-Z0-9.-]+$') { throw 'URL de Supabase no valida.' }
            $urlPublica = (Read-Host 'URL HTTPS publica de la tienda').TrimEnd('/')
            if ($urlPublica -notmatch '^https://[a-zA-Z0-9.-]+$') { throw 'URL publica no valida.' }
            $config.vars | Add-Member NoteProperty 'SUPABASE_URL' $urlAuth -Force
            $config.vars | Add-Member NoteProperty 'APP_ORIGIN' $urlPublica -Force
            Write-Host "Autoriza en Supabase > Authentication > URL Configuration: $urlPublica/cuenta.html"
            Write-Host 'Configura el SMTP de Supabase para enviar confirmaciones y recuperacion a tus clientes.'
        }
        if ($ConfigurarTurnstile) {
            $config.vars | Add-Member NoteProperty 'TURNSTILE_SITE_KEY' (Read-Host 'Site key de Turnstile') -Force
        }
        $bucket = Read-Host "Nombre de tu bucket R2 existente [$($config.r2_buckets[0].bucket_name)]"
        if ($bucket) { $config.r2_buckets[0].bucket_name = $bucket }
        [IO.File]::WriteAllText((Join-Path $proyecto 'wrangler.jsonc'),($config | ConvertTo-Json -Depth 20),[Text.UTF8Encoding]::new($false))
    }
    Ejecutar 'git' @('status','--short')
    Ejecutar 'git' @('add','--all')
    $archivos = @(& git diff --cached --name-only)
    foreach ($archivo in $archivos) {
        if ($archivo -match '(^|/)(\.dev\.vars(?:\..*)?|\.env(?:\..*)?|\.wrangler|\.runtime|node_modules)(/|$)|\.(sqlite(?:-wal|-shm)?|pem|key)$') {
            & git restore --staged -- $archivo
            throw "Se excluyo un archivo privado: $archivo. Revisa .gitignore."
        }
    }
    if ($archivos.Count -gt 0) { Ejecutar 'git' @('commit','-m',$Mensaje) }
    Ejecutar 'git' @('fetch','origin',$Rama)
    & git merge-base --is-ancestor "origin/$Rama" HEAD
    if ($LASTEXITCODE -ne 0) { throw 'Integra los cambios remotos antes de hacer push. No se uso force.' }
    Ejecutar 'git' @('push','--set-upstream','origin',$Rama)
    if ($DesplegarCloudflare) {
        Wrangler @('d1','migrations','apply','DB','--remote')
        Ejecutar 'node' @('scripts/preparar-catalogo.cjs','--remote')
        if ($configurarProveedor) { Guardar-Secreto 'SUPABASE_ANON_KEY' }
        if ($ConfigurarTurnstile) { Guardar-Secreto 'TURNSTILE_SECRET' }
        Ejecutar 'npm.cmd' @('run','build')
        Wrangler @('deploy')
        if ((Read-Host 'Vincular el propietario verificado como Admin remoto? Escribe ADMIN') -ceq 'ADMIN') {
            Ejecutar 'node' @('scripts/crear-admin.cjs','--externo')
            Wrangler @('d1','execute','DB','--remote','--file','.wrangler/admin.sql')
            Remove-Item -LiteralPath '.wrangler/admin.sql' -Force
        }
    }
    Write-Host 'Push completado.' -ForegroundColor Green
} finally { Pop-Location }
