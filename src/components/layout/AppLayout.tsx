'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { usePathname } from '@/i18n/navigation';
import { Navbar } from './Navbar';

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-screen mesh-bg">
      <Navbar />

      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={pathname}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.2, ease: 'easeInOut' }}
          className="relative"
        >
          {children}
        </motion.main>
      </AnimatePresence>
    </div>
  );
}
