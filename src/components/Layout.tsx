import { TopHeader } from './TopHeader';
import { Footer } from './Footer';

interface LayoutProps {
  children: React.ReactNode;
}

export function Layout({ children }: LayoutProps) {
  return (
    <div className="min-h-screen bg-white dark:bg-gray-900 flex flex-col overflow-x-hidden">
      <TopHeader />
      <main id="main-content" className="relative flex-1 min-w-0 overflow-x-hidden">
        {children}
      </main>
      <Footer />
    </div>
  );
}
