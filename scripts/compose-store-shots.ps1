Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$rawDir = Join-Path $root 'store-assets\raw'
$esDir = Join-Path $root 'store-assets\screenshots\es'
$enDir = Join-Path $root 'store-assets\screenshots\en'
New-Item -ItemType Directory -Force -Path $esDir, $enDir | Out-Null
Get-ChildItem $esDir, $enDir -Filter '*.png' -ErrorAction SilentlyContinue | Remove-Item -Force

function New-RoundedRectPath {
  param([float]$X, [float]$Y, [float]$W, [float]$H, [float]$R)
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $R * 2
  $p.AddArc($X, $Y, $d, $d, 180, 90)
  $p.AddArc($X + $W - $d, $Y, $d, $d, 270, 90)
  $p.AddArc($X + $W - $d, $Y + $H - $d, $d, $d, 0, 90)
  $p.AddArc($X, $Y + $H - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

function Color-Hex {
  param([string]$Hex, [int]$Alpha = 255)
  $c = [System.Drawing.ColorTranslator]::FromHtml($Hex)
  return [System.Drawing.Color]::FromArgb($Alpha, $c.R, $c.G, $c.B)
}

function Draw-StoreCard {
  param(
    [string]$RawPath,
    [string]$OutPath,
    [string]$TopHex,
    [string]$BotHex,
    [string]$AccentHex,
    [string]$GlowHex,
    [string]$Badge,
    [string]$Line1,
    [string]$Line2,
    [string]$Footer
  )

  $W = 1080
  $H = 1920
  $bmp = New-Object System.Drawing.Bitmap($W, $H, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

  # 1. Deep themed vertical gradient backdrop
  $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
    (New-Object System.Drawing.Point(0, 0)),
    (New-Object System.Drawing.Point(0, $H)),
    (Color-Hex $TopHex),
    (Color-Hex $BotHex)
  )
  $g.FillRectangle($bgBrush, 0, 0, $W, $H)
  $bgBrush.Dispose()

  # 2. Radial atmospheric glow behind phone
  $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
  $glowPath.AddEllipse(-120, 220, 1320, 1460)
  $glowBrush = New-Object System.Drawing.Drawing2D.PathGradientBrush($glowPath)
  $glowBrush.CenterColor = Color-Hex $GlowHex 95
  $glowBrush.SurroundColors = @((Color-Hex $TopHex 0))
  $g.FillPath($glowBrush, $glowPath)
  $glowBrush.Dispose()
  $glowPath.Dispose()

  # 3. Subtle sci-fi grid & orbital arcs
  $gridPen = New-Object System.Drawing.Pen((Color-Hex $AccentHex 22), 1.5)
  for ($gx = 90; $gx -lt $W; $gx += 90) {
    $g.DrawLine($gridPen, $gx, 0, $gx, 520)
  }
  for ($gy = 90; $gy -lt 520; $gy += 90) {
    $g.DrawLine($gridPen, 0, $gy, $W, $gy)
  }
  $gridPen.Dispose()

  $arcPen = New-Object System.Drawing.Pen((Color-Hex $AccentHex 42), 2.5)
  $g.DrawEllipse($arcPen, -220, -180, 1520, 760)
  $g.DrawEllipse($arcPen, -140, 1560, 1360, 620)
  $arcPen.Dispose()

  # 4. Crisp stars/sparks accent dots
  $dotBrush = New-Object System.Drawing.SolidBrush((Color-Hex '#f8fafc' 110))
  $sparkBrush = New-Object System.Drawing.SolidBrush((Color-Hex $AccentHex 160))
  $coords = @(@(92,130),@(975,180),@(140,340),@(935,380),@(72,760),@(1006,820),@(88,1540),@(992,1620),@(185,1725),@(890,1740))
  for ($i = 0; $i -lt $coords.Count; $i++) {
    $r = if ($i % 3 -eq 0) { 6 } else { 4 }
    $b = if ($i % 2 -eq 0) { $sparkBrush } else { $dotBrush }
    $g.FillEllipse($b, $coords[$i][0], $coords[$i][1], $r, $r)
  }
  $dotBrush.Dispose()
  $sparkBrush.Dispose()

  # 5. Top pill badge
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center

  $badgeFont = New-Object System.Drawing.Font('Segoe UI', 25, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $badgeMeasure = $g.MeasureString($Badge, $badgeFont)
  $badgeW = [Math]::Min(940, [Math]::Ceiling($badgeMeasure.Width) + 74)
  $badgeH = 58
  $badgeX = ($W - $badgeW) / 2.0
  $badgeY = 74
  $badgePath = New-RoundedRectPath $badgeX $badgeY $badgeW $badgeH 29
  $badgeFill = New-Object System.Drawing.SolidBrush((Color-Hex '#070e1f' 195))
  $badgeBorder = New-Object System.Drawing.Pen((Color-Hex $AccentHex 190), 2.5)
  $g.FillPath($badgeFill, $badgePath)
  $g.DrawPath($badgeBorder, $badgePath)
  $badgeTextBrush = New-Object System.Drawing.SolidBrush((Color-Hex $AccentHex))
  $g.DrawString($Badge, $badgeFont, $badgeTextBrush, (New-Object System.Drawing.RectangleF($badgeX, $badgeY, $badgeW, $badgeH)), $sf)
  $badgeFill.Dispose(); $badgeBorder.Dispose(); $badgePath.Dispose(); $badgeTextBrush.Dispose(); $badgeFont.Dispose()

  # 6. Bold 2-line headline with drop shadow
  $textW = [float]($W - 72)
  $titleFont = New-Object System.Drawing.Font('Segoe UI', 78, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $shadowBrush = New-Object System.Drawing.SolidBrush((Color-Hex '#020617' 210))
  $line1Brush = New-Object System.Drawing.SolidBrush((Color-Hex '#f8fafc'))
  $line2Brush = New-Object System.Drawing.SolidBrush((Color-Hex $AccentHex))
  $r1 = New-Object System.Drawing.RectangleF(36, 156, $textW, 92)
  $r2 = New-Object System.Drawing.RectangleF(36, 242, $textW, 92)
  $r1s = New-Object System.Drawing.RectangleF(36, 161, $textW, 92)
  $r2s = New-Object System.Drawing.RectangleF(36, 247, $textW, 92)
  $g.DrawString($Line1, $titleFont, $shadowBrush, $r1s, $sf)
  $g.DrawString($Line1, $titleFont, $line1Brush, $r1, $sf)
  $g.DrawString($Line2, $titleFont, $shadowBrush, $r2s, $sf)
  $g.DrawString($Line2, $titleFont, $line2Brush, $r2, $sf)
  $titleFont.Dispose(); $shadowBrush.Dispose(); $line1Brush.Dispose(); $line2Brush.Dispose()

  # 7. Metallic rounded phone frame holding raw real in-game screenshot (zero cropping on any aspect)
  $img = [System.Drawing.Image]::FromFile($RawPath)
  try {
    $pad = 14
    $maxInW = 768
    $maxInH = 1344
    $srcRatio = $img.Width / [double]$img.Height
    if (($maxInW / [double]$maxInH) -gt $srcRatio) {
      $inH = $maxInH
      $inW = [int][math]::Round($inH * $srcRatio)
    } else {
      $inW = $maxInW
      $inH = [int][math]::Round($inW / $srcRatio)
    }
    $frameW = $inW + $pad * 2
    $frameH = $inH + $pad * 2
    $frameX = [int][math]::Round(($W - $frameW) / 2.0)
    $frameY = [int][math]::Round(364 + (($maxInH + $pad * 2) - $frameH) / 2.0)
    $frameR = 44

    for ($s = 14; $s -ge 2; $s -= 4) {
      $shPath = New-RoundedRectPath ($frameX - $s) ($frameY - $s + 12) ($frameW + $s * 2) ($frameH + $s * 2) ($frameR + $s)
      $shBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 0, 0, 0))
      $g.FillPath($shBrush, $shPath)
      $shBrush.Dispose(); $shPath.Dispose()
    }

    $bezelPath = New-RoundedRectPath $frameX $frameY $frameW $frameH $frameR
    $bezelFill = New-Object System.Drawing.SolidBrush((Color-Hex '#050914'))
    $bezelBorder = New-Object System.Drawing.Pen((Color-Hex $AccentHex 220), 5)
    $g.FillPath($bezelFill, $bezelPath)
    $g.DrawPath($bezelBorder, $bezelPath)
    $bezelFill.Dispose(); $bezelBorder.Dispose(); $bezelPath.Dispose()

    $inX = $frameX + $pad
    $inY = $frameY + $pad
    $inPath = New-RoundedRectPath $inX $inY $inW $inH ($frameR - 12)

    $g.SetClip($inPath)
    $g.DrawImage(
      $img,
      (New-Object System.Drawing.Rectangle($inX, $inY, $inW, $inH)),
      (New-Object System.Drawing.Rectangle(0, 0, $img.Width, $img.Height)),
      [System.Drawing.GraphicsUnit]::Pixel
    )
    $g.ResetClip()

    $innerEdge = New-Object System.Drawing.Pen((Color-Hex '#ffffff' 48), 2)
    $g.DrawPath($innerEdge, $inPath)
    $innerEdge.Dispose(); $inPath.Dispose()
  } finally {
    $img.Dispose()
  }

  # 8. Bottom feature pill
  $footFont = New-Object System.Drawing.Font('Segoe UI', 24, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $footMeasure = $g.MeasureString($Footer, $footFont)
  $footW = [Math]::Min(1000, [Math]::Ceiling($footMeasure.Width) + 74)
  $footH = 66
  $footX = ($W - $footW) / 2.0
  $footY = 1794
  $footPath = New-RoundedRectPath $footX $footY $footW $footH 33
  $footFill = New-Object System.Drawing.SolidBrush((Color-Hex '#070e1f' 215))
  $footBorder = New-Object System.Drawing.Pen((Color-Hex $AccentHex 165), 2.5)
  $g.FillPath($footFill, $footPath)
  $g.DrawPath($footBorder, $footPath)
  $footTextBrush = New-Object System.Drawing.SolidBrush((Color-Hex '#f1f5f9'))
  $g.DrawString($Footer, $footFont, $footTextBrush, (New-Object System.Drawing.RectangleF($footX, $footY, $footW, $footH)), $sf)
  $footFill.Dispose(); $footBorder.Dispose(); $footPath.Dispose(); $footTextBrush.Dispose(); $footFont.Dispose()
  $sf.Dispose()

  $bmp.Save($OutPath, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $g.Dispose()
}

$slides = @(
  @{
    raw = '01.png'; top = '#0a1428'; bot = '#2b180a'; accent = '#fbbf24'; glow = '#f59e0b';
    esFile = '01-escudron-3d.png';
    esBadge = '◆ ACCIÓN 3D A UNA MANO ◆'; esL1 = 'MULTIPLICA TU'; esL2 = 'ESCUADRÓN';
    esFoot = 'Puertas tácticas · Armas evolutivas · Combate frenético';
    enFile = '01-squad-runner.png';
    enBadge = '◆ ONE-HAND 3D ACTION ◆'; enL1 = 'MULTIPLY YOUR'; enL2 = 'SQUAD';
    enFoot = 'Tactical gates · Weapon upgrades · Non-stop action';
  },
  @{
    raw = '02.png'; top = '#1a0a16'; bot = '#380f12'; accent = '#fb923c'; glow = '#ef4444';
    esFile = '02-jefes-epicos.png';
    esBadge = '◆ DUELOS CONTRA COLOSOS ◆'; esL1 = 'DERROTA A'; esL2 = 'JEFES ÉPICOS';
    esFoot = 'Ataques únicos · Jefes planetarios · Asedios de ciudadela';
    enFile = '02-epic-bosses.png';
    enBadge = '◆ COLOSSAL SHOWDOWNS ◆'; enL1 = 'DEFEAT EPIC'; enL2 = 'BOSSES';
    enFoot = 'Unique attacks · Planetary bosses · Citadel sieges';
  },
  @{
    raw = '07.png'; top = '#0e1424'; bot = '#2a1610'; accent = '#60a5fa'; glow = '#2563eb';
    esFile = '03-asedio-tactico.png';
    esBadge = '◆ BATALLA POR LA CIUDADELA ◆'; esL1 = 'ASEDIA'; esL2 = 'CIUDADELAS';
    esFoot = 'Despliega marines, escopeteros, motos y artilleros';
    enFile = '03-citadel-siege.png';
    enBadge = '◆ CITADEL SIEGE MODE ◆'; enL1 = 'SIEGE ENEMY'; enL2 = 'CITADELS';
    enFoot = 'Deploy marines, shotgunners, bikes & gunners';
  },
  @{
    raw = '03.png'; top = '#07172b'; bot = '#0c2944'; accent = '#38bdf8'; glow = '#0ea5e9';
    esFile = '04-defensa-de-torres.png';
    esBadge = '◆ DEFENSA DE CAPITALES ◆'; esL1 = 'DEFIENDE'; esL2 = 'CON TORRETAS';
    esFoot = 'Gatling · Criogénicas · Morteros · Barricadas tácticas';
    enFile = '04-tower-defense.png';
    enBadge = '◆ CAPITAL DEFENSE ◆'; enL1 = 'BUILD TURRETS'; enL2 = 'HOLD THE LINE';
    enFoot = 'Gatling · Cryo · Mortar turrets · Tactical barricades';
  },
  @{
    raw = '04.png'; top = '#050819'; bot = '#20103a'; accent = '#facc15'; glow = '#6366f1';
    esFile = '05-viaje-espacial.png';
    esBadge = '◆ SALTO HIPERESPACIAL ◆'; esL1 = 'PILOTA ENTRE'; esL2 = 'PLANETAS';
    esFoot = 'Valkar-IV · Kryos-9 · Pyros-Prime · Nexo Zero';
    enFile = '05-hyperspace-flight.png';
    enBadge = '◆ HYPERSPACE FLIGHT ◆'; enL1 = 'FLY THROUGH'; enL2 = 'HYPERSPACE';
    enFoot = 'Valkar-IV · Kryos-9 · Pyros-Prime · Nexo Zero';
  },
  @{
    raw = '05.png'; top = '#071022'; bot = '#0f2347'; accent = '#7dd3fc'; glow = '#3b82f6';
    esFile = '06-mapa-galactico.png';
    esBadge = '◆ CAMPAÑA GALÁCTICA ◆'; esL1 = '4 PLANETAS'; esL2 = '48 SECTORES';
    esFoot = 'Globo 3D interactivo · Tributos pasivos · Viaje rápido';
    enFile = '06-galactic-campaign.png';
    enBadge = '◆ GALACTIC CAMPAIGN ◆'; enL1 = '4 PLANETS'; enL2 = '48 SECTORS';
    enFoot = 'Interactive 3D globe · Passive income · Fast travel';
  },
  @{
    raw = '08.png'; top = '#1a0c18'; bot = '#101b36'; accent = '#f59e0b'; glow = '#c2410c';
    esFile = '07-comics-con-voz.png';
    esBadge = '◆ HISTORIA ILUSTRADA ◆'; esL1 = 'CÓMICS CON'; esL2 = 'VOZ E HISTORIA';
    esFoot = '12 capítulos ilustrados · Narración y subtítulos';
    enFile = '07-voiced-comics.png';
    enBadge = '◆ ILLUSTRATED STORY ◆'; enL1 = 'VOICED STORY'; enL2 = 'COMICS';
    enFoot = '12 illustrated chapters · Narration & subtitles';
  },
  @{
    raw = '06.png'; top = '#151029'; bot = '#2b1f09'; accent = '#fcd34d'; glow = '#eab308';
    esFile = '08-skins-3d.png';
    esBadge = '◆ SIN ANUNCIOS NI COMPRAS ◆'; esL1 = 'SKINS 3D'; esL2 = 'SIN PAGAR';
    esFoot = 'Vitrina 360° · 20 idiomas · 100 % offline';
    enFile = '08-3d-skins.png';
    enBadge = '◆ NO ADS · NO IAP ◆'; enL1 = '3D SKINS'; enL2 = '100% FREE';
    enFoot = '360° showcase · 20 languages · 100% offline';
  }
)

foreach ($s in $slides) {
  $rawPath = Join-Path $rawDir $s.raw
  if (-not (Test-Path $rawPath)) { throw "Missing raw capture: $rawPath" }
  Draw-StoreCard -RawPath $rawPath -OutPath (Join-Path $esDir $s.esFile) `
    -TopHex $s.top -BotHex $s.bot -AccentHex $s.accent -GlowHex $s.glow `
    -Badge $s.esBadge -Line1 $s.esL1 -Line2 $s.esL2 -Footer $s.esFoot
  Draw-StoreCard -RawPath $rawPath -OutPath (Join-Path $enDir $s.enFile) `
    -TopHex $s.top -BotHex $s.bot -AccentHex $s.accent -GlowHex $s.glow `
    -Badge $s.enBadge -Line1 $s.enL1 -Line2 $s.enL2 -Footer $s.enFoot
}

Write-Output 'STORE_SCREENSHOTS_COMPOSED_OK'
Get-ChildItem $esDir, $enDir | Select-Object @{N='Lang';E={$_.Directory.Name}}, Name, @{N='KB';E={[math]::Round($_.Length/1KB)}} | Format-Table -AutoSize
