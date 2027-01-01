/**
 * Privacy policy and terms of use (AR / FR / EN).
 * Written against Algerian Law 18-07 on personal data, as amended by Law 25-11 (2025).
 * Bump LEGAL_VERSION whenever the text changes: signup stores the version the user accepted.
 */
export const LEGAL_VERSION = "2027-01-01";
export const LEGAL_CONTACT_EMAIL = "ranimeftah1@gmail.com";

export type LegalSection = { h: string; p?: string[]; list?: string[] };
export type LegalDoc = { title: string; updated: string; intro: string; sections: LegalSection[] };
type Lang = "ar" | "fr" | "en";

const E = LEGAL_CONTACT_EMAIL;

export const PRIVACY: Record<Lang, LegalDoc> = {
  ar: {
    title: "سياسة الخصوصية",
    updated: "آخر تحديث: 27 ديسمبر 2026",
    intro:
      "توضح هذه السياسة كيف تجمع منصة AuditNova معطياتك الشخصية وتستعملها وتحميها، طبقاً للقانون رقم 18-07 المتعلق بحماية الأشخاص الطبيعيين في مجال معالجة المعطيات ذات الطابع الشخصي، المعدّل والمتمّم بالقانون رقم 25-11.",
    sections: [
      {
        h: "المسؤول عن المعالجة",
        p: [
          `المسؤولة عن معالجة المعطيات هي مفتاح رنيم، صاحبة مشروع AuditNova. للتواصل في كل ما يخص معطياتك: ${E}.`,
        ],
      },
      {
        h: "المعطيات التي نجمعها",
        list: [
          "معطيات الحساب: الاسم واللقب، البريد الإلكتروني، رقم الهاتف، الولاية، نوع الحساب ولغة الواجهة.",
          "معطيات المؤسسة التي تدخلها: بطاقة المؤسسة، الفواتير، التصريحات الجبائية، القوائم المالية والمستندات.",
          "معطيات العمال التي تدخلها في كشوف الأجور: الاسم والأجر الخام والاقتطاعات. أنت مسؤول عن إعلام عمالك بذلك.",
          "محتوى المحادثات مع المساعد الذكي والملفات التي ترفعها.",
          "ما تكتبه في مجتمع أوديتنوفا (منشورات، ردود، تصويت) وفي الغرف (رسائل، قرارات، محاضر).",
          "صوتك في الغرف إذا دخلت بالميكروفون: ينتقل مباشرة ومشفّراً بين متصفحات الأعضاء. لا نسجّله ولا نحتفظ به.",
          "ملف الطالب: مسار التخرج وما تكتبه فيه، ونتائج التمارين. لا يراه إلا أنت، والمشرف الذي تدعوه ما دمت لم تُنهِ وصوله.",
          "ما تكتبه في صفحة «اتصل بنا»: اسمك وبريدك ورسالتك.",
          "سجل تغييرات ملف المؤسسة: من غيّر ماذا ومتى، والقيمة قبله وبعده. يراه صاحب الملف ومحاسبه، ويبقى ما بقي الحساب.",
          "طلبات الاشتراك ووصل الدفع الذي ترفعه: لا يراها إلا أنت وإدارة المنصة. وعدد أسئلتك للمساعد في اليوم، لتطبيق حدود الباقة.",
          "معطيات تقنية ضرورية لتشغيل الخدمة: جلسة الدخول، اللغة والمظهر المحفوظان في متصفحك.",
        ],
      },
      {
        h: "لماذا نستعملها",
        list: [
          "تقديم الخدمة: الحسابات الجبائية، حفظ ملفاتك، الدروس، فرص الاستثمار والمراسلة.",
          "مشاركة ما تختار مشاركته فقط، مع الحسابات التي تحددها أنت.",
          "عرض منشوراتك وردودك باسمك لكل الأعضاء المسجلين. أما الغرفة فلا يراها إلا أعضاؤها، ويبقى محضرها عند من كانوا فيها.",
          "الرد على طلباتك ورسائلك، وإرسال رسائل الحساب (التفعيل واستعادة كلمة المرور).",
          "تأمين المنصة ومنع الاستعمال غير المشروع.",
        ],
        p: [
          "أساس المعالجة هو موافقتك عند إنشاء الحساب وتنفيذ الخدمة التي طلبتها. لا نبيع معطياتك، ولا نستعملها للإشهار.",
        ],
      },
      {
        h: "من يعالج معطياتك معنا",
        list: [
          "Supabase: قاعدة البيانات والملفات والمصادقة، على خوادم في فرانكفورت بألمانيا.",
          "Cloudflare: تشغيل الموقع وإيصاله، ومساعدة متصفحات أعضاء الغرفة على الاتصال ببعضها. عند تعذّر الاتصال المباشر يمرّ الصوت مشفّراً عبر خوادمها. الاتصال المباشر يُظهر عنوان الإنترنت (IP) لأجهزة بقية أعضاء الغرفة. وتقرأ أيضاً صور الفواتير التي تختارها في صفحة الفواتير: لا نحتفظ بالصورة بعد القراءة، ولا تُستعمل لتدريب النماذج.",
          "Google (Gemini): معالجة الأسئلة والنصوص والملفات التي ترسلها إلى المساعد الذكي وأدوات التحليل الذكي. إذا شغّلت «أرفق بسؤالي أرقام مؤسستي» تُرسل معه مجاميع ملفك بلا أسماء ولا أرقام فواتير، وتراها قبل الإرسال. الخدمة المجانية من Google قد تستعمل ما يُرسل إليها لتحسين منتجاتها: لا تكتب فيها سراً.",
          "Brevo: إرسال رسائل البريد الإلكتروني الخاصة بالحساب.",
          "Telegram: إشعار الإدارة بوصول طلب اشتراك أو وصل أو رسالة، دون اسمك ولا بريدك ولا محتواها.",
        ],
        p: [
          "يقع بعض هؤلاء المزودين خارج الجزائر. نقل المعطيات إلى الخارج يخضع لرقابة السلطة الوطنية لحماية المعطيات ذات الطابع الشخصي (ANPDP)، ونعمل على استكمال إجراءات التصريح والترخيص لديها.",
        ],
      },
      {
        h: "مدة الحفظ",
        p: [
          "نحتفظ بمعطياتك ما دام حسابك مفتوحاً. عند طلب الحذف نمحو الحساب وكل المعطيات المرتبطة به في أجل أقصاه 30 يوماً، باستثناء ما يفرض القانون الاحتفاظ به. قد تبقى نسخ في النسخ الاحتياطية لمزود الاستضافة حتى انتهاء دورتها.",
          "رسائل صفحة «اتصل بنا» نستعملها للرد عليك فقط، ونمحوها بعد 12 شهراً، أو قبل ذلك إذا طلبت.",
        ],
      },
      {
        h: "كيف نحمي معطياتك",
        list: [
          "اتصال مشفّر (HTTPS) بين متصفحك والمنصة.",
          "قواعد وصول في قاعدة البيانات تجعل كل حساب لا يرى إلا معطياته وما شورك معه.",
          "ملفاتك في مجلد خاص بحسابك، ولا يصل إليها إلا من تمنحه الإذن.",
        ],
      },
      {
        h: "حقوقك",
        list: [
          "حق الإعلام والاطلاع على معطياتك والحصول على نسخة منها.",
          "حق التصحيح والتحديث.",
          "حق الاعتراض على المعالجة وسحب الموافقة.",
          "حق طلب الحذف.",
        ],
        p: [
          `يمكنك تنزيل معطياتك أو طلب حذف حسابك من صفحة «بياناتي وخصوصيتي» داخل لوحة التحكم، أو بمراسلتنا على ${E}. ويحق لك تقديم شكوى إلى السلطة الوطنية لحماية المعطيات ذات الطابع الشخصي.`,
        ],
      },
      {
        h: "تعديل هذه السياسة",
        p: [
          "إذا غيّرنا هذه السياسة تغييراً جوهرياً، نعلمك داخل المنصة قبل سريان التغيير ونطلب موافقتك من جديد عند الحاجة.",
        ],
      },
    ],
  },
  fr: {
    title: "Politique de confidentialité",
    updated: "Dernière mise à jour : 27 décembre 2026",
    intro:
      "Cette politique explique comment AuditNova collecte, utilise et protège vos données personnelles, conformément à la loi n° 18-07 relative à la protection des personnes physiques dans le traitement des données à caractère personnel, modifiée et complétée par la loi n° 25-11.",
    sections: [
      {
        h: "Responsable du traitement",
        p: [
          `La responsable du traitement est Ranim Meftah, porteuse du projet AuditNova. Pour toute question sur vos données : ${E}.`,
        ],
      },
      {
        h: "Données collectées",
        list: [
          "Données du compte : nom et prénom, e-mail, téléphone, wilaya, type de compte et langue.",
          "Données d'entreprise que vous saisissez : fiche entreprise, factures, déclarations fiscales, états financiers et documents.",
          "Données des salariés saisies dans la paie : nom, salaire brut et retenues. Il vous revient d'en informer vos salariés.",
          "Contenu des échanges avec l'assistant IA et fichiers que vous déposez.",
          "Ce que vous écrivez dans la Communauté AuditNova (publications, réponses, votes) et dans les salles de travail (messages, décisions, procès-verbaux).",
          "Votre voix dans les salles, si vous activez le micro : elle circule en direct et chiffrée entre les navigateurs des membres. Nous ne l'enregistrons pas et ne la conservons pas.",
          "Le dossier de l'étudiant : parcours de fin d'études, travaux écrits et résultats des exercices. Vous seul le voyez, avec l'encadrant que vous invitez tant que vous ne mettez pas fin à son accès.",
          "Ce que vous écrivez sur la page « Contact » : votre nom, votre e-mail et votre message.",
          "Le journal des modifications du dossier de l'entreprise : qui a changé quoi et quand, avec la valeur avant et après. Le titulaire du dossier et son comptable le voient ; il est gardé tant que le compte existe.",
          "Vos demandes d'abonnement et le reçu de paiement que vous envoyez : seuls vous et l'administration les voyez. Et le nombre de vos questions à l'assistant par jour, pour appliquer les limites de la formule.",
          "Données techniques nécessaires au service : session de connexion, langue et thème enregistrés dans votre navigateur.",
        ],
      },
      {
        h: "Finalités",
        list: [
          "Fournir le service : calculs fiscaux, conservation de vos dossiers, cours, opportunités d'investissement et messagerie.",
          "Partager uniquement ce que vous choisissez de partager, avec les comptes que vous désignez.",
          "Montrer vos publications et réponses, sous votre nom, à tous les membres inscrits. Une salle de travail n'est visible que de ses membres, qui gardent son procès-verbal.",
          "Répondre à vos demandes et envoyer les e-mails du compte (activation, mot de passe).",
          "Sécuriser la plateforme et prévenir les usages abusifs.",
        ],
        p: [
          "Le traitement repose sur votre consentement lors de l'inscription et sur l'exécution du service demandé. Nous ne vendons pas vos données et ne les utilisons pas à des fins publicitaires.",
        ],
      },
      {
        h: "Sous-traitants",
        list: [
          "Supabase : base de données, fichiers et authentification, serveurs à Francfort (Allemagne).",
          "Cloudflare : hébergement et diffusion du site, et mise en relation des navigateurs des membres d'une salle. Si la connexion directe est impossible, la voix passe, chiffrée, par ses serveurs. Une connexion directe rend votre adresse IP visible des appareils des autres membres de la salle. Il lit aussi les photos de factures que vous choisissez dans la page Factures : la photo n'est pas conservée après la lecture et ne sert pas à entraîner des modèles.",
          "Google (Gemini) : traitement des questions, textes et fichiers envoyés à l'assistant IA et aux outils d'analyse. Si vous activez « Joindre les chiffres de mon entreprise », les totaux de votre dossier partent avec la question, sans nom ni numéro de facture, et vous les voyez avant l'envoi. Le service gratuit de Google peut utiliser ce qu'il reçoit pour améliorer ses produits : n'y écrivez rien de secret.",
          "Brevo : envoi des e-mails du compte.",
          "Telegram : prévenir l'administration qu'une demande, un reçu ou un message est arrivé, sans votre nom, votre e-mail ni son contenu.",
        ],
        p: [
          "Certains prestataires sont situés hors d'Algérie. Le transfert de données à l'étranger relève du contrôle de l'Autorité nationale de protection des données à caractère personnel (ANPDP) ; nous finalisons les formalités de déclaration et d'autorisation auprès d'elle.",
        ],
      },
      {
        h: "Durée de conservation",
        p: [
          "Vos données sont conservées tant que votre compte est ouvert. Sur demande de suppression, le compte et ses données sont effacés sous 30 jours au plus, sauf obligation légale de conservation. Des copies peuvent subsister dans les sauvegardes de l'hébergeur jusqu'à la fin de leur cycle.",
          "Les messages de la page « Contact » servent uniquement à vous répondre. Ils sont effacés après 12 mois, ou avant si vous le demandez.",
        ],
      },
      {
        h: "Sécurité",
        list: [
          "Connexion chiffrée (HTTPS) entre votre navigateur et la plateforme.",
          "Règles d'accès en base de données : chaque compte ne voit que ses données et ce qui lui est partagé.",
          "Vos fichiers sont dans un dossier propre à votre compte, accessible seulement aux personnes autorisées.",
        ],
      },
      {
        h: "Vos droits",
        list: [
          "Droit d'information et d'accès, et d'obtenir une copie de vos données.",
          "Droit de rectification et de mise à jour.",
          "Droit d'opposition et de retrait du consentement.",
          "Droit de demander la suppression.",
        ],
        p: [
          `Vous pouvez télécharger vos données ou demander la suppression de votre compte depuis la page « Mes données et confidentialité » du tableau de bord, ou en écrivant à ${E}. Vous pouvez aussi saisir l'ANPDP.`,
        ],
      },
      {
        h: "Modifications",
        p: [
          "En cas de modification substantielle, nous vous informons dans la plateforme avant son entrée en vigueur et redemandons votre accord si nécessaire.",
        ],
      },
    ],
  },
  en: {
    title: "Privacy policy",
    updated: "Last updated: 27 December 2026",
    intro:
      "This policy explains how AuditNova collects, uses and protects your personal data, in line with Algerian Law No. 18-07 on the protection of natural persons in the processing of personal data, as amended by Law No. 25-11.",
    sections: [
      {
        h: "Data controller",
        p: [
          `The data controller is Ranim Meftah, founder of the AuditNova project. For anything about your data: ${E}.`,
        ],
      },
      {
        h: "Data we collect",
        list: [
          "Account data: first and last name, email, phone, wilaya, account type and interface language.",
          "Company data you enter: company profile, invoices, tax returns, financial statements and documents.",
          "Employee data you enter in payroll: name, gross salary and deductions. You are responsible for informing your employees.",
          "Conversations with the AI assistant and files you upload.",
          "What you write in the AuditNova Community (posts, replies, votes) and in work rooms (messages, decisions, minutes).",
          "Your voice in the rooms, if you turn on the microphone: it travels live and encrypted between the members' browsers. We do not record or keep it.",
          "The student file: your graduation path, what you write along it and your exercise results. Only you see it, and the supervisor you invite until you end their access.",
          "What you write on the contact page: your name, email and message.",
          "The change log of a company's file: who changed what and when, with the value before and after. The owner of the file and their accountant see it; it is kept as long as the account exists.",
          "Your subscription requests and the payment receipt you upload: only you and the platform's administrators see them. And how many questions you ask the assistant each day, to apply the limits of your plan.",
          "Technical data needed to run the service: sign-in session, language and theme stored in your browser.",
        ],
      },
      {
        h: "Why we use it",
        list: [
          "To provide the service: tax calculations, storing your files, courses, investment opportunities and messaging.",
          "To share only what you choose to share, with the accounts you choose.",
          "Showing your posts and replies, under your name, to every registered member. A work room is visible only to its members, who keep its minutes.",
          "To answer your requests and send account emails (activation, password reset).",
          "To secure the platform and prevent misuse.",
        ],
        p: [
          "Processing is based on the consent you give at sign-up and on providing the service you asked for. We do not sell your data or use it for advertising.",
        ],
      },
      {
        h: "Who processes your data with us",
        list: [
          "Supabase: database, files and authentication, on servers in Frankfurt, Germany.",
          "Cloudflare: hosting and delivery of the site, and helping the browsers of a room's members reach each other. When a direct connection is not possible, the voice passes, encrypted, through its servers. A direct connection makes your IP address visible to the other room members' devices. It also reads the pictures of invoices you choose on the Invoices page: the picture is not kept after it is read and is not used to train models.",
          "Google (Gemini): processing questions, text and files sent to the AI assistant and analysis tools. If you turn on “Attach my company’s figures”, the totals of your file go with the question, without names or invoice numbers, and you see them before they are sent. Google's free service may use what it receives to improve its products: do not write secrets in it.",
          "Brevo: sending account emails.",
          "Telegram: telling the administrators that a request, a receipt or a message has arrived, without your name, email or its content.",
        ],
        p: [
          "Some providers are located outside Algeria. Transfers of data abroad are overseen by the National Authority for the Protection of Personal Data (ANPDP); we are completing the declaration and authorisation formalities with it.",
        ],
      },
      {
        h: "Retention",
        p: [
          "We keep your data while your account is open. When you ask for deletion, the account and its data are erased within 30 days at most, except where the law requires us to keep them. Copies may remain in the hosting provider's backups until their cycle ends.",
          "Messages from the contact page are used only to answer you. They are erased after 12 months, or earlier if you ask.",
        ],
      },
      {
        h: "Security",
        list: [
          "Encrypted connection (HTTPS) between your browser and the platform.",
          "Database access rules: each account sees only its own data and what is shared with it.",
          "Your files sit in a folder of their own for your account, reachable only by people you authorise.",
        ],
      },
      {
        h: "Your rights",
        list: [
          "Right to information and access, and to get a copy of your data.",
          "Right to rectification and update.",
          "Right to object and to withdraw consent.",
          "Right to request deletion.",
        ],
        p: [
          `You can download your data or request account deletion from the "My data & privacy" page in the dashboard, or by writing to ${E}. You may also complain to the ANPDP.`,
        ],
      },
      {
        h: "Changes",
        p: [
          "If we change this policy substantially, we tell you inside the platform before the change applies and ask for your consent again where needed.",
        ],
      },
    ],
  },
};

export const TERMS: Record<Lang, LegalDoc> = {
  ar: {
    title: "شروط الاستخدام",
    updated: "آخر تحديث: 27 ديسمبر 2026",
    intro:
      "تنظم هذه الشروط استعمالك لمنصة AuditNova. بإنشاء حساب أو استعمال المنصة، فإنك توافق عليها وعلى سياسة الخصوصية.",
    sections: [
      {
        h: "الخدمة",
        p: [
          "AuditNova منصة رقمية تجمع المؤسسات والمحاسبين والمدققين والمستثمرين والجامعات، وتوفر أدوات للحسابات الجبائية والمحاسبة والمتابعة المالية والتعلم والاستثمار.",
        ],
      },
      {
        h: "حسابك",
        list: [
          "تلتزم بتقديم معلومات صحيحة وتحديثها.",
          "أنت مسؤول عن سرية كلمة المرور وعن كل ما يتم من حسابك.",
          "يجب أن تكون مخولاً لإدخال معطيات المؤسسة والعمال التي تضعها في المنصة.",
        ],
      },
      {
        h: "طبيعة الحسابات والنتائج",
        p: [
          "الحسابات الجبائية والمحاسبية في المنصة مبنية على النصوص السارية عند آخر تحديث لها، وهي أداة مساعدة. لا تعوّض رأي محاسب أو خبير جبائي معتمد. تبقى أنت مسؤولاً عن صحة تصريحاتك وعن إيداعها في آجالها.",
          "إجابات المساعد الذكي وتحليلاته قد تحتوي على أخطاء. تحقق منها قبل الاعتماد عليها في أي قرار.",
        ],
      },
      {
        h: "معطياتك",
        p: [
          "معطيات مؤسستك ملك لك. لا نشاركها إلا مع من تختار أنت مشاركتها معه داخل المنصة، ويمكنك تنزيلها أو طلب حذفها في أي وقت.",
        ],
      },
      {
        h: "الاشتراك والدفع",
        list: [
          "كل الباقات مفتوحة مجاناً إلى اليوم الذي نُعلنه داخل المنصة لبداية الاشتراكات.",
          "تدفع السعر المعروض عند إرسال طلبك. لا يوجد تجديد تلقائي ولا نطلب رقم بطاقتك.",
          "تبدأ المدة بعد التحقق من الوصل، وتُضاف إلى ما بقي من اشتراكك.",
          "إذا لم يُقبل طلبك بعد الدفع، نعيد لك المبلغ كاملاً.",
          "عند نهاية المدة تنتقل إلى الباقة المجانية، وتبقى كل معطياتك مفتوحة.",
        ],
      },
      {
        h: "الاستعمال المقبول",
        list: [
          "يُمنع إدخال معطيات لا تملك حق معالجتها.",
          "يُمنع استعمال المنصة لأغراض غير مشروعة أو لنشر محتوى مضلل في فرص الاستثمار.",
          "يُمنع محاولة الوصول إلى حسابات أو معطيات الغير أو تعطيل المنصة.",
          "في مجتمع أوديتنوفا: يُمنع نشر معطيات سرية أو شخصية للغير، والإساءة، والإشهار المتكرر. يمكن للإدارة حذف ما يخالف ذلك.",
        ],
      },
      {
        h: "الملكية الفكرية",
        p: [
          "تصميم المنصة وبرمجتها ومحتواها التعليمي ملك لمشروع AuditNova أو لأصحابه. المحتوى الذي تنشره (دروس، مستندات) يبقى ملكاً لك، وتمنحنا حق عرضه للأشخاص الذين تحددهم.",
        ],
      },
      {
        h: "التوفر والمسؤولية",
        p: [
          "نعمل على أن تكون المنصة متاحة وآمنة، لكنها تُقدَّم كما هي في مرحلة النموذج الأولي، وقد تتوقف مؤقتاً للصيانة. لا نتحمل مسؤولية الأضرار غير المباشرة الناتجة عن استعمال النتائج دون مراجعتها.",
        ],
      },
      {
        h: "إيقاف الحساب",
        p: [
          "يمكنك حذف حسابك في أي وقت. ويمكننا إيقاف حساب يخالف هذه الشروط بعد إعلام صاحبه، إلا في حالة الخطر على المنصة أو على مستخدمين آخرين.",
        ],
      },
      {
        h: "القانون المطبق",
        p: [
          `تخضع هذه الشروط للقانون الجزائري، ويختص القضاء الجزائري بالنظر في أي نزاع بشأنها. للتواصل: ${E}.`,
        ],
      },
    ],
  },
  fr: {
    title: "Conditions d'utilisation",
    updated: "Dernière mise à jour : 27 décembre 2026",
    intro:
      "Ces conditions encadrent votre utilisation d'AuditNova. En créant un compte ou en utilisant la plateforme, vous les acceptez ainsi que la politique de confidentialité.",
    sections: [
      {
        h: "Le service",
        p: [
          "AuditNova est une plateforme numérique qui réunit entreprises, comptables, auditeurs, investisseurs et universités, avec des outils de calcul fiscal, de comptabilité, de suivi financier, d'apprentissage et d'investissement.",
        ],
      },
      {
        h: "Votre compte",
        list: [
          "Vous fournissez des informations exactes et les tenez à jour.",
          "Vous êtes responsable de la confidentialité de votre mot de passe et de toute action faite depuis votre compte.",
          "Vous devez être habilité à saisir les données d'entreprise et de salariés que vous déposez.",
        ],
      },
      {
        h: "Nature des calculs et résultats",
        p: [
          "Les calculs fiscaux et comptables reposent sur les textes en vigueur à leur dernière mise à jour ; ce sont des outils d'aide. Ils ne remplacent pas l'avis d'un comptable ou d'un fiscaliste agréé. Vous restez responsable de l'exactitude de vos déclarations et de leur dépôt dans les délais.",
          "Les réponses et analyses de l'assistant IA peuvent contenir des erreurs ; vérifiez-les avant toute décision.",
        ],
      },
      {
        h: "Vos données",
        p: [
          "Les données de votre entreprise vous appartiennent. Elles ne sont partagées qu'avec les personnes que vous choisissez dans la plateforme, et vous pouvez les télécharger ou demander leur suppression à tout moment.",
        ],
      },
      {
        h: "Abonnement et paiement",
        list: [
          "Toutes les formules sont ouvertes gratuitement jusqu'au jour, annoncé dans la plateforme, où les abonnements commencent.",
          "Vous payez le prix affiché lors de votre demande. Il n'y a pas de renouvellement automatique et nous ne demandons jamais votre numéro de carte.",
          "La durée commence après la vérification du reçu et s'ajoute à ce qui reste de votre abonnement.",
          "Si votre demande est refusée après paiement, la somme est remboursée en totalité.",
          "À la fin de la durée, vous passez à la formule gratuite et toutes vos données restent ouvertes.",
        ],
      },
      {
        h: "Usage acceptable",
        list: [
          "Ne pas saisir de données que vous n'avez pas le droit de traiter.",
          "Ne pas utiliser la plateforme à des fins illicites ni publier d'informations trompeuses dans les opportunités d'investissement.",
          "Ne pas tenter d'accéder aux comptes ou données d'autrui ni perturber la plateforme.",
          "Dans la Communauté AuditNova : pas de données confidentielles ou personnelles d'autrui, pas d'insultes, pas de publicité répétée. L'administration peut supprimer ce qui y contrevient.",
        ],
      },
      {
        h: "Propriété intellectuelle",
        p: [
          "La conception, le code et le contenu pédagogique de la plateforme appartiennent au projet AuditNova ou à leurs auteurs. Le contenu que vous publiez (cours, documents) reste le vôtre ; vous nous autorisez à l'afficher aux personnes que vous désignez.",
        ],
      },
      {
        h: "Disponibilité et responsabilité",
        p: [
          "Nous veillons à la disponibilité et à la sécurité de la plateforme, fournie en l'état au stade du prototype et pouvant être interrompue pour maintenance. Nous ne répondons pas des dommages indirects liés à l'usage de résultats non vérifiés.",
        ],
      },
      {
        h: "Suspension du compte",
        p: [
          "Vous pouvez supprimer votre compte à tout moment. Nous pouvons suspendre un compte qui enfreint ces conditions après en avoir informé son titulaire, sauf danger pour la plateforme ou d'autres utilisateurs.",
        ],
      },
      {
        h: "Droit applicable",
        p: [
          `Ces conditions sont régies par le droit algérien ; les juridictions algériennes sont compétentes pour tout litige. Contact : ${E}.`,
        ],
      },
    ],
  },
  en: {
    title: "Terms of use",
    updated: "Last updated: 27 December 2026",
    intro:
      "These terms govern your use of AuditNova. By creating an account or using the platform, you accept them and the privacy policy.",
    sections: [
      {
        h: "The service",
        p: [
          "AuditNova is a digital platform that brings together companies, accountants, auditors, investors and universities, with tools for tax calculation, accounting, financial follow-up, learning and investment.",
        ],
      },
      {
        h: "Your account",
        list: [
          "You provide accurate information and keep it up to date.",
          "You are responsible for keeping your password secret and for everything done from your account.",
          "You must be entitled to enter the company and employee data you put on the platform.",
        ],
      },
      {
        h: "Nature of calculations and results",
        p: [
          "Tax and accounting calculations are based on the texts in force at their last update; they are aids. They do not replace the advice of a certified accountant or tax adviser. You remain responsible for the accuracy of your returns and for filing them on time.",
          "Answers and analyses from the AI assistant may contain errors; check them before relying on them for any decision.",
        ],
      },
      {
        h: "Your data",
        p: [
          "Your company's data belongs to you. It is shared only with the people you choose inside the platform, and you can download it or ask for its deletion at any time.",
        ],
      },
      {
        h: "Subscription and payment",
        list: [
          "Every plan is open free of charge until the day, announced inside the platform, when subscriptions start.",
          "You pay the price shown when you send your request. Nothing renews by itself and we never ask for your card number.",
          "The period starts once the receipt is checked and adds to what is left of your subscription.",
          "If your request is refused after you paid, the full amount is returned.",
          "At the end of the period you move to the free plan and all your data stays open.",
        ],
      },
      {
        h: "Acceptable use",
        list: [
          "Do not enter data you have no right to process.",
          "Do not use the platform for unlawful purposes or publish misleading information in investment opportunities.",
          "Do not try to access other people's accounts or data, or disrupt the platform.",
          "In the AuditNova Community: no confidential or personal data about others, no abuse, no repeated advertising. The administrators may remove what breaks this rule.",
        ],
      },
      {
        h: "Intellectual property",
        p: [
          "The platform's design, code and learning content belong to the AuditNova project or their authors. Content you publish (courses, documents) remains yours; you allow us to display it to the people you choose.",
        ],
      },
      {
        h: "Availability and liability",
        p: [
          "We work to keep the platform available and secure; it is provided as is at prototype stage and may pause for maintenance. We are not liable for indirect damage arising from using results without checking them.",
        ],
      },
      {
        h: "Account suspension",
        p: [
          "You can delete your account at any time. We may suspend an account that breaches these terms after informing its holder, except where it endangers the platform or other users.",
        ],
      },
      {
        h: "Governing law",
        p: [
          `These terms are governed by Algerian law, and Algerian courts have jurisdiction over any dispute. Contact: ${E}.`,
        ],
      },
    ],
  },
};
