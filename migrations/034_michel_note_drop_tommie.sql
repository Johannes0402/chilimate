-- Michel: de toelichting "Tom = Tommie" hoort niet meer in de overlegregel.
update investors
set notes = replace(notes, '; Tom = Tommie', '')
where display_name = 'Michel'
  and notes like '%Tom = Tommie%';
