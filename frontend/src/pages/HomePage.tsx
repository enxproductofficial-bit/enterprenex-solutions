import HeroSection from '../components/HeroSection';
import ServicesSection from '../components/ServicesSection';
import PortfolioSection from '../components/PortfolioSection';
import TechStackSection from '../components/TechStackSection';
import ProcessSection from '../components/ProcessSection';
import FaqSection from '../components/FaqSection';
import { getFaqPageJsonLd } from '../data/faqData';
import CTABanner from '../components/CTABanner';
import SEOHead from '../components/SEOHead';

export default function HomePage() {
  const faqSchema = getFaqPageJsonLd();

  return (
    <>
      <SEOHead
        title="Enterprenex Solutions | Software Development & AI/ML Solutions Company"
        description="Enterprenex Solutions builds scalable enterprise software, AI/ML models, cloud web & mobile apps, and custom ERP systems engineered for growth."
        canonical="https://enterprenexsolution.com/"
        jsonLd={faqSchema}
      />
      <main id="main-content">
        <HeroSection />
        <ServicesSection />
        <PortfolioSection />
        <TechStackSection />
        <ProcessSection />
        <FaqSection />
        <CTABanner />
      </main>
    </>
  );
}
