import { useEffect, useState } from 'react';

/** An on/off setting saved in this browser; with an attribute, also set on <html> for global.css */
export const useSavedFlag = (storageKey: string, attribute?: string, isOnAtFirst = false) => {
  const [isOn, setIsOn] = useState(
    () => (localStorage.getItem(storageKey) ?? String(isOnAtFirst)) === 'true',
  );

  useEffect(() => {
    if (attribute) document.documentElement.toggleAttribute(attribute, isOn);
    localStorage.setItem(storageKey, String(isOn));
  }, [isOn, storageKey, attribute]);

  const toggleHandler = () => setIsOn(!isOn);

  return { isOn, toggleHandler };
};
