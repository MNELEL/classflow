import { createClientFromRequest } from 'npm:@base44/sdk@0.8.31';

// Scheduled function: runs every 5 minutes, checks for upcoming lessons and sends reminders
// Teacher-supplied lesson text is interpolated into HTML emails sent to every
// app user, so it must be escaped — otherwise a lesson title or notes field
// could inject markup and links into a trusted sender's message.
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);

    // Block anonymous callers — platform-scheduled invocations authenticate
    // as service role (isAuthenticated true, no user); anonymous direct calls
    // have no token at all.
    const isAuth = await base44.auth.isAuthenticated();
    if (!isAuth) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    const user = await base44.auth.me().catch(() => null);
    if (user && user.role !== 'admin') {
      return Response.json({ error: 'Forbidden' }, { status: 403 });
    }

    const now = new Date();
    const dayMap = { 0: 'sun', 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri', 6: 'sat' };
    const todayKey = dayMap[now.getDay()];
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();

    // Only check on school days
    if (!['sun', 'mon', 'tue', 'wed', 'thu'].includes(todayKey)) {
      return Response.json({ status: 'weekend' });
    }

    // Find week_start for this week (Sunday)
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - now.getDay());
    const weekStartStr = weekStart.toISOString().split('T')[0];

    const plans = await base44.asServiceRole.entities.WeeklyPlan.filter({ week_start: weekStartStr });
    if (!plans.length) return Response.json({ status: 'no_plan' });

    const plan = plans[0];
    const todayBlock = plan.days?.find(d => d.day_key === todayKey);
    if (!todayBlock?.items?.length) return Response.json({ status: 'no_lessons_today' });

    // Get all users to notify
    const users = await base44.asServiceRole.entities.User.list();
    const remindersKey = `reminder_sent_${weekStartStr}_${todayKey}`;

    const sentReminders = [];

    for (const lesson of todayBlock.items) {
      const lessonHour = lesson.hour || 0;
      // Send reminder 15 minutes before the lesson
      const reminderMinuteOfDay = lessonHour * 60 - 15;
      const currentMinuteOfDay = currentHour * 60 + currentMinute;

      // Check if we're within the 5-minute window for this reminder
      if (currentMinuteOfDay >= reminderMinuteOfDay && currentMinuteOfDay < reminderMinuteOfDay + 5) {
        const reminderKey = `${remindersKey}_${lesson.id}`;

        // Check if reminder was already sent (using a simple entity to track)
        const existing = await base44.asServiceRole.entities.SentReminder?.filter?.({ reminder_key: reminderKey }).catch(() => []);
        if (existing?.length > 0) continue;

        // Send email to all users
        for (const user of users) {
          if (!user.email) continue;

          const safeTitle = escapeHtml(lesson.title);
          const safeSubject = escapeHtml(lesson.subject);
          const safeNotes = escapeHtml(lesson.notes);
          const subject = `🔔 שיעור עוד 15 דקות: ${safeTitle}`;
          const body = `
שלום ${escapeHtml(user.full_name || 'מורה')},

שיעור "${safeTitle}" מתחיל בעוד 15 דקות (בשעה ${String(lessonHour).padStart(2, '0')}:00).

${safeSubject ? `מקצוע: ${safeSubject}` : ''}
${safeNotes ? `הערות: ${safeNotes}` : ''}

היכנס למערכת כדי לצפות בחומרי השיעור:
https://classflow.base44.app/library

בהצלחה!
ClassFlow
          `.trim();

          await base44.asServiceRole.integrations.Core.SendEmail({
            to: user.email,
            subject,
            body,
            from_name: 'ClassFlow',
          });
        }

        // Mark reminder as sent
        await base44.asServiceRole.entities.SentReminder?.create?.({
          reminder_key: reminderKey,
          lesson_title: lesson.title,
          lesson_hour: lessonHour,
          sent_at: now.toISOString(),
        }).catch(() => {});

        sentReminders.push(lesson.title);
      }
    }

    return Response.json({ status: 'ok', reminders_sent: sentReminders });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
});