-- 2027 volgt de begroting 2027. Loon bewaker en de oude loonpost horen daar niet bij.
delete from budget_items
where year = 2027
  and label in ('Loon Bewaker', 'Loon Dennis');
