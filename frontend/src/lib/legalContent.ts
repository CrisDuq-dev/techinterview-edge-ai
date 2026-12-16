/**
 * Texto legal que muestra la tarjeta de Términos y Condiciones.
 * Para cambiar el responsable o el correo de contacto, edita SOLO las dos constantes de abajo.
 * Si cambias el contenido de las secciones, sube CONSENT_VERSION en lib/consent.ts.
 */
export const LEGAL_RESPONSIBLE = "Cristian Camilo Duque Franco";
export const LEGAL_CONTACT_EMAIL = "cristian.duquefranco@gmail.com";

export interface LegalSection {
  title: string;
  paragraphs?: string[];
  bullets?: string[];
}

interface LegalCopy {
  title: string;
  intro: string;
  versionLabel: string;
  sections: LegalSection[];
  checkTerms: string;
  checkData: string;
  decline: string;
  accept: string;
  declinedNote: string;
  readOnlyClose: string;
  footnote: string;
}

const es: LegalCopy = {
  title: "Términos, condiciones y tratamiento de datos",
  intro:
    "En TechInterview Edge AI nos importa la seguridad, y la tuya también. Por eso, antes de continuar te explicamos con claridad cómo funciona la plataforma, qué datos tratamos y qué derechos tienes según la ley colombiana.",
  versionLabel: "Versión 1.0 · diciembre de 2026",
  sections: [
    {
      title: "1. Responsable del tratamiento",
      paragraphs: [
        `TechInterview Edge AI es un proyecto desarrollado por ${LEGAL_RESPONSIBLE}, quien actúa como responsable del tratamiento de los datos personales recolectados en la plataforma.`,
        `Para consultas, reclamos o solicitudes sobre tus datos escribe a ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
    {
      title: "2. Qué datos recopilamos",
      bullets: [
        "Datos de la prueba: el nombre que escribes, la tecnología y el nivel elegidos, tus respuestas, puntajes, estado y fecha.",
        "Datos de cuenta (entrevistadores y usuarios con cuenta): nombre, usuario, empresa o rol, y tu contraseña guardada de forma cifrada (nunca en texto legible).",
        "Datos técnicos: un identificador anónimo del navegador, la dirección IP (para limitar intentos abusivos) y señales de integridad de la prueba, como cambios de pestaña o pérdida de foco.",
        "Mensajes que escribas en el chat con el asistente TECHI o con el entrevistador.",
      ],
      paragraphs: [
        "No te pedimos datos sensibles (salud, origen étnico, religión, orientación política o sexual, datos biométricos). Por favor no los escribas en tus respuestas.",
      ],
    },
    {
      title: "3. Para qué los usamos",
      bullets: [
        "Realizar la prueba y generar tu evaluación y tu reporte.",
        "Mostrar el resultado al entrevistador que te invitó, si entraste por un enlace.",
        "Proteger la integridad de la prueba y prevenir fraudes o abusos.",
        "Mantener la seguridad de la plataforma y mejorar su funcionamiento.",
      ],
      paragraphs: ["No vendemos tus datos ni los usamos para publicidad."],
    },
    {
      title: "4. Evaluación con inteligencia artificial y monitoreo",
      paragraphs: [
        "Tus respuestas son evaluadas por un modelo de inteligencia artificial siguiendo una rúbrica. La IA puede equivocarse: el resultado es una referencia y no reemplaza la decisión de una persona.",
        "Durante la prueba la plataforma detecta si cambias de pestaña o pierdes el foco de la ventana; si ocurre varias veces, la prueba puede bloquearse. No usamos tu cámara, tu micrófono ni grabamos tu pantalla.",
      ],
    },
    {
      title: "5. Con quién compartimos los datos",
      paragraphs: [
        "Si entras por un enlace de invitación, el entrevistador o la empresa dueña del enlace puede ver tu nombre, tus respuestas, tu calificación y la opinión de la IA.",
        "Usamos Cloudflare como proveedor tecnológico (alojamiento, base de datos y servicio de IA). Sus servidores pueden estar fuera de Colombia, y con tu autorización aceptas esa transmisión de datos. Solo entregamos datos a una autoridad cuando la ley lo exige.",
      ],
    },
    {
      title: "6. Tus derechos como titular (Ley 1581 de 2012)",
      bullets: [
        "Conocer, actualizar y rectificar tus datos personales.",
        "Solicitar prueba de la autorización que nos diste y ser informado del uso que se da a tus datos.",
        "Presentar quejas ante la Superintendencia de Industria y Comercio (SIC) por infracciones a la ley.",
        "Revocar la autorización y/o solicitar la supresión de tus datos cuando no se respeten los principios, derechos y garantías legales.",
        "Acceder de forma gratuita a tus datos personales.",
      ],
      paragraphs: [
        `Para ejercerlos escribe a ${LEGAL_CONTACT_EMAIL}. Atendemos las consultas en máximo 10 días hábiles (prorrogables 5 más) y los reclamos en máximo 15 días hábiles (prorrogables 8 más), según los artículos 14 y 15 de la Ley 1581.`,
      ],
    },
    {
      title: "7. Por cuánto tiempo guardamos los datos",
      paragraphs: [
        "Mientras sean necesarios para las finalidades descritas, o hasta que solicites su supresión, salvo que una norma nos obligue a conservarlos. Puedes eliminar tus pruebas de práctica desde el historial.",
      ],
    },
    {
      title: "8. Seguridad",
      bullets: [
        "Conexión cifrada (HTTPS).",
        "Contraseñas almacenadas con hash (PBKDF2) y sesión protegida con cookie HttpOnly.",
        "Límite de intentos de acceso y cierre automático de la sesión por inactividad.",
      ],
      paragraphs: [
        "Ninguna medida es infalible, pero aplicamos medidas técnicas razonables conforme al principio de seguridad de la Ley 1581.",
      ],
    },
    {
      title: "9. Uso aceptable",
      paragraphs: [
        "Al usar la plataforma te comprometes a dar información veraz, no suplantar a otra persona y no usar ayudas externas (otra IA o terceros) si la prueba lo prohíbe.",
        "Tampoco puedes intentar acceder sin autorización, vulnerar o sobrecargar la plataforma: la Ley 1273 de 2009 sanciona estas conductas como delitos informáticos. El contenido de la plataforma está protegido por derechos de autor (Ley 23 de 1982 y Decisión Andina 351 de 1993) y no puede copiarse ni redistribuirse sin autorización.",
      ],
    },
    {
      title: "10. Menores de edad",
      paragraphs: [
        "La plataforma está dirigida a mayores de 18 años. Los datos de niños, niñas y adolescentes tienen protección especial (artículo 7 de la Ley 1581) y no los recolectamos de forma intencional.",
      ],
    },
    {
      title: "11. Alcance y responsabilidad",
      paragraphs: [
        "El servicio se ofrece con fines de práctica y evaluación orientativa. Los resultados no garantizan una contratación, y TechInterview Edge AI no responde por las decisiones que terceros tomen con ellos ni por interrupciones ajenas a su control (internet o proveedores), en la medida en que la ley lo permita.",
      ],
    },
    {
      title: "12. Normas colombianas que nos rigen",
      bullets: [
        "Constitución Política de Colombia, artículos 15 (habeas data) y 20.",
        "Ley 1581 de 2012 (protección de datos personales) y Decreto 1377 de 2013, compilado en el Decreto 1074 de 2015.",
        "Ley 1273 de 2009 (delitos informáticos).",
        "Ley 527 de 1999 (mensajes de datos: validez de tu aceptación electrónica).",
        "Ley 1480 de 2011 (Estatuto del Consumidor) y Ley 23 de 1982 (derechos de autor).",
      ],
      paragraphs: [
        "La autoridad de protección de datos en Colombia es la Superintendencia de Industria y Comercio (sic.gov.co).",
      ],
    },
    {
      title: "13. Cambios y ley aplicable",
      paragraphs: [
        "Si cambiamos estos términos o el tratamiento de datos, te pediremos aceptarlos de nuevo. Se rigen por las leyes de la República de Colombia.",
      ],
    },
  ],
  checkTerms: "He leído y acepto los Términos y Condiciones.",
  checkData:
    "Autorizo de forma previa, expresa e informada el tratamiento de mis datos personales para las finalidades descritas, incluida su transmisión a proveedores tecnológicos fuera de Colombia.",
  decline: "No acepto",
  accept: "Aceptar y continuar",
  declinedNote:
    "Sin tu aceptación no podemos continuar, porque necesitamos tu autorización para tratar los datos de la prueba.",
  readOnlyClose: "Cerrar",
  footnote: "Tu aceptación se registra en este navegador con la fecha y la versión de los términos.",
};

const en: LegalCopy = {
  title: "Terms, conditions and data processing",
  intro:
    "At TechInterview Edge AI we care about security, and yours too. That is why, before you continue, we explain clearly how the platform works, which data we process and which rights you have under Colombian law.",
  versionLabel: "Version 1.0 · December 2026",
  sections: [
    {
      title: "1. Data controller",
      paragraphs: [
        `TechInterview Edge AI is a project developed by ${LEGAL_RESPONSIBLE}, who acts as the controller of the personal data collected on the platform.`,
        `For questions, claims or requests about your data, write to ${LEGAL_CONTACT_EMAIL}.`,
      ],
    },
    {
      title: "2. What data we collect",
      bullets: [
        "Test data: the name you type, the technology and level you choose, your answers, scores, status and date.",
        "Account data (interviewers and account users): name, username, company or role, and your password stored in encrypted form (never as readable text).",
        "Technical data: an anonymous browser identifier, the IP address (to limit abusive attempts) and test integrity signals, such as tab switches or loss of window focus.",
        "Messages you write in the chat with the TECHI assistant or with the interviewer.",
      ],
      paragraphs: [
        "We do not ask for sensitive data (health, ethnic origin, religion, political or sexual orientation, biometric data). Please do not write it in your answers.",
      ],
    },
    {
      title: "3. What we use it for",
      bullets: [
        "To run the test and generate your evaluation and report.",
        "To show the result to the interviewer who invited you, if you came in through a link.",
        "To protect the integrity of the test and prevent fraud or abuse.",
        "To keep the platform secure and improve how it works.",
      ],
      paragraphs: ["We do not sell your data or use it for advertising."],
    },
    {
      title: "4. Artificial intelligence evaluation and monitoring",
      paragraphs: [
        "Your answers are evaluated by an artificial intelligence model following a rubric. The AI can make mistakes: the result is a reference and does not replace a person's decision.",
        "During the test the platform detects whether you switch tabs or lose window focus; if this happens several times, the test may be blocked. We do not use your camera or microphone, and we do not record your screen.",
      ],
    },
    {
      title: "5. Who we share data with",
      paragraphs: [
        "If you enter through an invitation link, the interviewer or company that owns the link can see your name, answers, score and the AI's opinion.",
        "We use Cloudflare as a technology provider (hosting, database and AI service). Its servers may be outside Colombia, and by authorizing the processing you accept that transmission of data. We only hand data to an authority when the law requires it.",
      ],
    },
    {
      title: "6. Your rights as a data subject (Law 1581 of 2012)",
      bullets: [
        "To know, update and correct your personal data.",
        "To request proof of the authorization you gave us and to be informed about how your data is used.",
        "To file complaints with the Superintendence of Industry and Commerce (SIC) for violations of the law.",
        "To revoke the authorization and/or request deletion of your data when legal principles, rights and guarantees are not respected.",
        "To access your personal data free of charge.",
      ],
      paragraphs: [
        `To exercise them, write to ${LEGAL_CONTACT_EMAIL}. We answer queries within 10 business days (extendable by 5) and claims within 15 business days (extendable by 8), under articles 14 and 15 of Law 1581.`,
      ],
    },
    {
      title: "7. How long we keep the data",
      paragraphs: [
        "As long as it is needed for the purposes described, or until you request its deletion, unless a rule requires us to keep it. You can delete your practice tests from the history.",
      ],
    },
    {
      title: "8. Security",
      bullets: [
        "Encrypted connection (HTTPS).",
        "Passwords stored with a hash (PBKDF2) and sessions protected by an HttpOnly cookie.",
        "Limits on access attempts and automatic sign-out after inactivity.",
      ],
      paragraphs: [
        "No measure is infallible, but we apply reasonable technical measures in line with the security principle of Law 1581.",
      ],
    },
    {
      title: "9. Acceptable use",
      paragraphs: [
        "By using the platform you agree to give truthful information, not impersonate anyone and not use outside help (another AI or third parties) if the test forbids it.",
        "You also may not try to gain unauthorized access to, break or overload the platform: Law 1273 of 2009 punishes these acts as computer crimes. The platform's content is protected by copyright (Law 23 of 1982 and Andean Decision 351 of 1993) and may not be copied or redistributed without permission.",
      ],
    },
    {
      title: "10. Minors",
      paragraphs: [
        "The platform is intended for people over 18. Data of children and teenagers has special protection (article 7 of Law 1581) and we do not collect it intentionally.",
      ],
    },
    {
      title: "11. Scope and liability",
      paragraphs: [
        "The service is offered for practice and indicative evaluation. Results do not guarantee hiring, and TechInterview Edge AI is not liable for decisions third parties make with them or for interruptions beyond its control (internet or providers), to the extent the law allows.",
      ],
    },
    {
      title: "12. Colombian rules that apply",
      bullets: [
        "Political Constitution of Colombia, articles 15 (habeas data) and 20.",
        "Law 1581 of 2012 (personal data protection) and Decree 1377 of 2013, compiled in Decree 1074 of 2015.",
        "Law 1273 of 2009 (computer crimes).",
        "Law 527 of 1999 (data messages: validity of your electronic acceptance).",
        "Law 1480 of 2011 (Consumer Statute) and Law 23 of 1982 (copyright).",
      ],
      paragraphs: [
        "The data protection authority in Colombia is the Superintendence of Industry and Commerce (sic.gov.co).",
      ],
    },
    {
      title: "13. Changes and governing law",
      paragraphs: [
        "If we change these terms or how data is processed, we will ask you to accept them again. They are governed by the laws of the Republic of Colombia.",
      ],
    },
  ],
  checkTerms: "I have read and accept the Terms and Conditions.",
  checkData:
    "I give my prior, express and informed authorization to process my personal data for the purposes described, including its transmission to technology providers outside Colombia.",
  decline: "I do not accept",
  accept: "Accept and continue",
  declinedNote:
    "We cannot continue without your acceptance, because we need your authorization to process the test data.",
  readOnlyClose: "Close",
  footnote: "Your acceptance is recorded in this browser with the date and the version of the terms.",
};

export function getLegalCopy(lang: string): LegalCopy {
  return lang === "es" ? es : en;
}
