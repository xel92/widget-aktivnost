obs = obslua
function script_description()
    return 'Starts rank cards and Streamer.bot when OBS opens. Run Install.cmd once first. No changes to scenes or streaming settings.'
end
function script_load(settings)
    local launcher = script_path() .. 'Launch.ps1'
    os.execute('start "" /b powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' .. launcher .. '" -ServicesOnly')
end
