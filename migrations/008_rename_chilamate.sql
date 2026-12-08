-- Brand correction: display name Chilimate → Chilamate (domains unchanged).
update settings
set value = replace(value, 'Chilimate', 'Chilamate')
where value like '%Chilimate%';
