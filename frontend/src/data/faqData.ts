export interface FaqItem {
  question: string;
  answer: string;
  category?: string;
}

export const OFFICIAL_COMPANY_FAQS: FaqItem[] = [
  {
    question: 'What services does Enterprenex Solutions provide?',
    answer: 'Enterprenex Solutions provides full-lifecycle enterprise technology services, including custom software engineering, Artificial Intelligence & Machine Learning development, web application engineering, native iOS/Android mobile app development, custom ERP & CRM systems, cloud DevOps infrastructure, and dedicated IT staff augmentation.',
    category: 'Services'
  },
  {
    question: 'Does the company develop custom software?',
    answer: 'Yes. We engineer bespoke, tailor-made software solutions specifically designed to solve complex business bottlenecks. Every platform is architected from the ground up with scalable microservices, bank-grade encryption, role-based access control (RBAC), and high-throughput databases.',
    category: 'Engineering'
  },
  {
    question: 'Does the company provide AI and Machine Learning solutions?',
    answer: 'Yes. We design and deploy intelligent AI systems, autonomous AI agents, multi-modal copilots, natural language processing (NLP) pipelines, computer vision algorithms, and Retrieval-Augmented Generation (RAG) vector search workflows using OpenAI, Claude, Gemini, LangChain, and Python.',
    category: 'Artificial Intelligence'
  },
  {
    question: 'Does the company develop mobile applications?',
    answer: 'Yes. Enterprenex Solutions develops native and cross-platform mobile applications for iOS and Android. Our mobile apps adhere to platform design standards, zero-lag performance, offline-first syncing, and biometric hardware authentication.',
    category: 'Mobile'
  },
  {
    question: 'What industries does Enterprenex Solutions serve?',
    answer: 'We serve diverse industries including Banking & FinTech, Enterprise Workforce Management, Hospitality & Dining, Educational Institutions & Libraries, Healthcare & Pharmaceuticals, Logistics & Supply Chain, and High-Growth SaaS Startups.',
    category: 'Industries'
  },
  {
    question: 'How can customers start a project with Enterprenex Solutions?',
    answer: 'Starting a project is streamlined into 3 simple steps: 1) Initial discovery consultation to map your technical requirements, 2) Milestone scoping and architecture proposal, and 3) Agile sprint onboarding with dedicated engineering teams and transparent weekly demonstrations.',
    category: 'Process'
  },
  {
    question: 'How can customers request a quotation or project estimate?',
    answer: 'You can request a free consultation and project quote by filling out our online inquiry form on our Contact Page, emailing our architecture board at contact@enterprenexsolution.com, or instantly connecting with our solutions team via WhatsApp at +91-9226860060. We provide detailed estimates within 24 business hours.',
    category: 'Sales'
  }
];

/**
 * Returns Schema.org FAQPage structured data for Google & AI search engines
 */
export const getFaqPageJsonLd = (faqs: FaqItem[] = OFFICIAL_COMPANY_FAQS) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: faqs.map((faq) => ({
    '@type': 'Question',
    name: faq.question,
    acceptedAnswer: {
      '@type': 'Answer',
      text: faq.answer
    }
  }))
});
