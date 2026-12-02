import type { Metadata } from 'next';
import { HeroSection } from '@/components/home/HeroSection';
import { FeatureGrid } from '@/components/home/FeatureGrid';
import { CreditDashboard } from '@/components/home/CreditDashboard';

export const metadata: Metadata = {
  title: 'Dashboard',
};

export default function HomePage() {
  return (
    <div className="container mx-auto max-w-7xl px-4 md:px-6 py-8 space-y-12">
      <HeroSection />
      <FeatureGrid />
      <CreditDashboard />
    </div>
  );
}
