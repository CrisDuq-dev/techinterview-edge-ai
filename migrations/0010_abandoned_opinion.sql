-- Opinión automática para los participantes que ya estaban "Descartado" sin opinión.
UPDATE interview_sessions
SET executive_summary =
      'El participante decidió salir de la prueba antes de terminarla. ' ||
      'Pudo deberse a problemas del dispositivo, del navegador o de la conexión a internet (Wi-Fi), ' ||
      'pero no se puede confirmar el motivo. ' ||
      CASE
        WHEN (SELECT COUNT(*) FROM interview_turns t
              WHERE t.session_id = interview_sessions.id AND t.answered_at IS NOT NULL) = 0
        THEN 'No alcanzó a responder ninguna pregunta.'
        ELSE 'Alcanzó a responder ' ||
             (SELECT COUNT(*) FROM interview_turns t
              WHERE t.session_id = interview_sessions.id AND t.answered_at IS NOT NULL) ||
             ' de ' || total_questions || ' preguntas.'
      END ||
      ' No hay información suficiente para evaluar su desempeño; se recomienda contactarlo y ofrecerle una nueva oportunidad.',
    summary_lang = 'es'
WHERE status = 'abandoned' AND executive_summary IS NULL;
