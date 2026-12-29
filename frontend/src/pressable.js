/** Makes a clickable card or row work with the keyboard as well as the mouse. */
export const pressable = (action, role = 'button') => ({
  onClick: action,
  tabIndex: 0,
  ...(role ? { role } : {}),
  onKeyDown: (e) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    action(e);
  },
});
