import React, { createContext, useContext, useState, ReactNode } from 'react';
import AlertDialog from '../components/AlertDialog';

interface AlertButton {
  text: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
}

interface AlertOptions {
  title: string;
  message?: string;
  buttons?: AlertButton[];
  errorDetail?: string;
}

interface AlertContextValue {
  showAlert: (opts: AlertOptions) => void;
}

const AlertContext = createContext<AlertContextValue | null>(null);

export function AlertProvider({ children }: { children: ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [alert, setAlert] = useState<AlertOptions | null>(null);

  const showAlert = (opts: AlertOptions) => {
    setAlert(opts);
    setVisible(true);
  };

  const hideAlert = () => {
    setVisible(false);
    setAlert(null);
  };

  return (
    <AlertContext.Provider value={{ showAlert }}>
      {children}
      <AlertDialog visible={visible} alert={alert} onClose={hideAlert} />
    </AlertContext.Provider>
  );
}

export function useAlert(): AlertContextValue {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error('useAlert must be used within AlertProvider');
  return ctx;
}

export type { AlertButton, AlertOptions };
