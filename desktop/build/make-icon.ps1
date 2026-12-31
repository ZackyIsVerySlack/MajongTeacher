# 把一张 PNG 转成多尺寸 ICO（Vista 起支持 PNG 压缩帧，体积小、边缘不糊）
Add-Type -AssemblyName System.Drawing

$src = Join-Path $PSScriptRoot 'icon-src.png'
$out = Join-Path $PSScriptRoot 'icon.ico'
$sizes = @(256, 128, 64, 48, 32, 16)

$img = [System.Drawing.Image]::FromFile((Resolve-Path $src).Path)
$frames = @()
foreach ($s in $sizes) {
  $bmp = New-Object System.Drawing.Bitmap($s, $s, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.DrawImage($img, 0, 0, $s, $s)
  $g.Dispose()
  $ms = New-Object System.IO.MemoryStream
  $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
  $frames += ,$ms.ToArray()
}
$img.Dispose()

$fs = [System.IO.File]::Create($out)
$bw = New-Object System.IO.BinaryWriter($fs)
$bw.Write([uint16]0)              # reserved
$bw.Write([uint16]1)              # type = icon
$bw.Write([uint16]$sizes.Count)   # count
$offset = 6 + 16 * $sizes.Count
for ($i = 0; $i -lt $sizes.Count; $i++) {
  $s = $sizes[$i]
  $len = $frames[$i].Length
  $dim = if ($s -ge 256) { 0 } else { $s }
  $bw.Write([byte]$dim)
  $bw.Write([byte]$dim)
  $bw.Write([byte]0)              # colorCount
  $bw.Write([byte]0)              # reserved
  $bw.Write([uint16]1)            # planes
  $bw.Write([uint16]32)           # bitCount
  $bw.Write([uint32]$len)
  $bw.Write([uint32]$offset)
  $offset += $len
}
foreach ($f in $frames) { $bw.Write($f) }
$bw.Flush(); $bw.Close(); $fs.Close()

"icon.ico " + (Get-Item $out).Length + " bytes"
