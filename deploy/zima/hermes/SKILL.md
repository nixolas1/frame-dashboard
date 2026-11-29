---
name: frame-dashboard
description: Read and edit the Samsung Frame wall dashboard on Zima. Use for TV or wall plans, daily and weekly focus, to-dos, painting packs and layout.
---
Use the terminal command `/opt/data/bin/frame-dashboard` for requests about the Frame dashboard. Dates accept today, tomorrow, or YYYY-MM-DD in Europe/Oslo. Resolve weekday names using Oslo time. Quote each task or focus as a single shell argument.

    /opt/data/bin/frame-dashboard show today
    /opt/data/bin/frame-dashboard focus tomorrow 'Finish the shelves'
    /opt/data/bin/frame-dashboard week-focus today 'Prepare for the move'
    /opt/data/bin/frame-dashboard add tomorrow 'Pick up parcel'
    /opt/data/bin/frame-dashboard done tomorrow 'Pick up parcel'
    /opt/data/bin/frame-dashboard rename tomorrow 'Pick up parcel' 'Pick up blue parcel'
    /opt/data/bin/frame-dashboard settings
    /opt/data/bin/frame-dashboard layout salon

Use show to find the exact task text before marking an existing item. The helper also supports reopen, remove, note and packs. Use settings to list valid pack IDs and pass the desired set to packs. Report successful writes after the command returns. The helper handles authentication and coordinates concurrent Hermes edits.
