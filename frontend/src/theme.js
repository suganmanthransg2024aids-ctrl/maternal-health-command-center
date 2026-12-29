import { createContext, useContext } from 'react';

export const ThemeContext = createContext({ theme: 'bright', toggleTheme: () => {} });
export const useTheme = () => useContext(ThemeContext);
