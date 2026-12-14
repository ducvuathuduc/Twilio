param(
    [Parameter(Mandatory = $true)][string]$Manifest,
    [Parameter(Mandatory = $true)][string]$Directory
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$items = Get-Content -LiteralPath $Manifest -Raw -Encoding utf8 | ConvertFrom-Json
$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$format = [System.Speech.AudioFormat.SpeechAudioFormatInfo]::new(
    24000,
    [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen,
    [System.Speech.AudioFormat.AudioChannel]::Mono
)
try {
    $installed = @($synth.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo.Name })
    foreach ($item in $items) {
        if ($item.voice -cnotin $installed) {
            throw "Missing required English desktop voice $($item.voice). Installed: $($installed -join ', ')"
        }
        $synth.SelectVoice($item.voice)
        $synth.SetOutputToWaveFile((Join-Path $Directory $item.file), $format)
        $builder = New-Object System.Speech.Synthesis.PromptBuilder
        foreach ($segment in $item.segments) {
            $builder.AppendText([string]$segment.text)
            if ($segment.pauseAfterMs) {
                $builder.AppendBreak([TimeSpan]::FromMilliseconds($segment.pauseAfterMs))
            }
        }
        $synth.Speak($builder)
        $synth.SetOutputToNull()
    }
} finally {
    $synth.Dispose()
}
