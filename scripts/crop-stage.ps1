param(
  [Parameter(Mandatory=$true)][string]$Src,
  [Parameter(Mandatory=$true)][string]$Dst,
  [int]$X = -1,
  [int]$Y = -1,
  [int]$W = -1,
  [int]$H = -1
)
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'

New-Item -ItemType Directory -Force -Path (Split-Path $Dst) | Out-Null
$bmp = [System.Drawing.Bitmap]::FromFile($Src)
try {
  $iw = $bmp.Width
  $ih = $bmp.Height

  if ($X -ge 0 -and $Y -ge 0 -and $W -gt 0 -and $H -gt 0) {
    $x0 = [Math]::Max(0, $X)
    $y0 = [Math]::Max(0, $Y)
    $cw = [Math]::Min($iw - $x0, $W)
    $ch = [Math]::Min($ih - $y0, $H)
  } else {
    # Find the exact crisp #game-stage border (subtle bright outline around the 480x880 stage)
    $bg = $bmp.GetPixel(2, 2)
    $midY = [int]($ih / 2)
    $midX = [int]($iw / 2)

    $isOuter = {
      param([System.Drawing.Color]$c)
      ([Math]::Abs($c.R - $bg.R) + [Math]::Abs($c.G - $bg.G) + [Math]::Abs($c.B - $bg.B)) -le 26
    }

    $left = 0
    for ($x = 0; $x -lt $midX; $x++) {
      if (-not (& $isOuter ($bmp.GetPixel($x, $midY)))) { $left = $x; break }
    }
    $right = $iw - 1
    for ($x = $iw - 1; $x -gt $midX; $x--) {
      if (-not (& $isOuter ($bmp.GetPixel($x, $midY)))) { $right = $x; break }
    }
    $top = 0
    for ($y = 0; $y -lt $midY; $y++) {
      if (-not (& $isOuter ($bmp.GetPixel($midX, $y)))) { $top = $y; break }
    }
    $bottom = $ih - 1
    for ($y = $ih - 1; $y -gt $midY; $y--) {
      if (-not (& $isOuter ($bmp.GetPixel($midX, $y)))) { $bottom = $y; break }
    }

    $x0 = [Math]::Min($iw - 2, $left + 3)
    $y0 = [Math]::Min($ih - 2, $top + 3)
    $cw = [Math]::Max(1, ($right - 3) - $x0)
    $ch = [Math]::Max(1, ($bottom - 3) - $y0)
  }

  $crop = New-Object System.Drawing.Bitmap($cw, $ch, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($crop)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.DrawImage(
    $bmp,
    (New-Object System.Drawing.Rectangle(0, 0, $cw, $ch)),
    (New-Object System.Drawing.Rectangle($x0, $y0, $cw, $ch)),
    [System.Drawing.GraphicsUnit]::Pixel
  )
  $g.Dispose()
  $crop.Save($Dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $crop.Dispose()
  Write-Output ("CROPPED $Dst -> ${cw}x${ch} (from ${iw}x${ih} at $x0,$y0)")
} finally {
  $bmp.Dispose()
}
