-- Margot is no longer part of this investor unit. Show the unit as Veer.
update investors
set display_name = 'Veer'
where id = '6272e7ed-34ff-4dc7-ad42-d4d8441508dd'
  and display_name = 'Veer/Margot';
