param(
  [Parameter(Mandatory=$true)][string]$IconSrc,
  [Parameter(Mandatory=$true)][string]$FeatureSrc
)

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
$storeDir = Join-Path $root 'store-assets'
$docsStoreDir = Join-Path $root 'docs\store'
$resDir = Join-Path $root 'android\app\src\main\res'

New-Item -ItemType Directory -Force -Path $storeDir, $docsStoreDir | Out-Null

function New-ResizedBitmap {
  param([System.Drawing.Image]$Img, [int]$W, [int]$H, [switch]$NoAlpha)
  $fmt = if ($NoAlpha) { [System.Drawing.Imaging.PixelFormat]::Format24bppRgb } else { [System.Drawing.Imaging.PixelFormat]::Format32bppArgb }
  $bmp = New-Object System.Drawing.Bitmap($W, $H, $fmt)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

  $srcRatio = $Img.Width / [double]$Img.Height
  $dstRatio = $W / [double]$H
  if ($srcRatio -gt $dstRatio) {
    $cropH = $Img.Height
    $cropW = [int][math]::Round($cropH * $dstRatio)
    $cropX = [int][math]::Round(($Img.Width - $cropW) / 2.0)
    $cropY = 0
  } else {
    $cropW = $Img.Width
    $cropH = [int][math]::Round($cropW / $dstRatio)
    $cropX = 0
    $cropY = [int][math]::Round(($Img.Height - $cropH) / 2.0)
  }
  $destRect = New-Object System.Drawing.Rectangle(0, 0, $W, $H)
  $srcRect = New-Object System.Drawing.Rectangle($cropX, $cropY, $cropW, $cropH)
  $g.DrawImage($Img, $destRect, $srcRect, [System.Drawing.GraphicsUnit]::Pixel)
  $g.Dispose()
  return $bmp
}

function New-RoundBitmap {
  param([System.Drawing.Image]$Img, [int]$Size)
  $sq = New-ResizedBitmap -Img $Img -W $Size -H $Size
  $out = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.Clear([System.Drawing.Color]::Transparent)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $path.AddEllipse(0, 0, $Size, $Size)
  $g.SetClip($path)
  $g.DrawImage($sq, 0, 0, $Size, $Size)
  $path.Dispose()
  $g.Dispose()
  $sq.Dispose()
  return $out
}

function New-AdaptiveForeground {
  param([System.Drawing.Image]$Img, [int]$Size)
  # Full-bleed adaptive foreground so circle/squircle/teardrop launcher masks never show a seam
  return (New-ResizedBitmap -Img $Img -W $Size -H $Size)
}

$iconImg = [System.Drawing.Image]::FromFile($IconSrc)
try {
  $icon512 = New-ResizedBitmap -Img $iconImg -W 512 -H 512 -NoAlpha
  $icon512.Save((Join-Path $storeDir 'play-store-icon-512.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $icon512.Save((Join-Path $docsStoreDir 'icon-512.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $icon512.Dispose()

  $densities = @(
    @{ name = 'mipmap-mdpi';    launcher = 48;  fg = 108 },
    @{ name = 'mipmap-hdpi';    launcher = 72;  fg = 162 },
    @{ name = 'mipmap-xhdpi';   launcher = 96;  fg = 216 },
    @{ name = 'mipmap-xxhdpi';  launcher = 144; fg = 324 },
    @{ name = 'mipmap-xxxhdpi'; launcher = 192; fg = 432 }
  )
  foreach ($d in $densities) {
    $dir = Join-Path $resDir $d.name
    New-Item -ItemType Directory -Force -Path $dir | Out-Null

    $sq = New-ResizedBitmap -Img $iconImg -W $d.launcher -H $d.launcher
    $sq.Save((Join-Path $dir 'ic_launcher.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $sq.Dispose()

    $rd = New-RoundBitmap -Img $iconImg -Size $d.launcher
    $rd.Save((Join-Path $dir 'ic_launcher_round.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $rd.Dispose()

    $fg = New-AdaptiveForeground -Img $iconImg -Size $d.fg
    $fg.Save((Join-Path $dir 'ic_launcher_foreground.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    $fg.Dispose()
  }
} finally {
  $iconImg.Dispose()
}

$featImg = [System.Drawing.Image]::FromFile($FeatureSrc)
try {
  $feat = New-ResizedBitmap -Img $featImg -W 1024 -H 500 -NoAlpha
  $feat.Save((Join-Path $storeDir 'play-store-feature-1024x500.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $feat.Save((Join-Path $docsStoreDir 'feature-1024x500.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $feat.Dispose()
} finally {
  $featImg.Dispose()
}

Write-Output 'ICONS_AND_FEATURE_EXPORTED_OK'
Get-Item (Join-Path $storeDir 'play-store-icon-512.png'), (Join-Path $storeDir 'play-store-feature-1024x500.png') | Select-Object Name, Length
