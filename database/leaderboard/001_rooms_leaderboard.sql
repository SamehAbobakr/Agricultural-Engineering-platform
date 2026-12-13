-- =====================================================================
-- لوحة الشرف للمسار التعليمي
--
-- أين يُنفَّذ؟  Supabase Dashboard → SQL Editor → New query → الصق الملف → Run.
-- آمن لإعادة التشغيل. لا ينشئ جداول ولا يغيّر بيانات: دالة قراءة فقط.
--
-- كيف تُحسب؟
--   النقاط           = SUM(user_task_completions.awarded_points)   (نفس مصدر نقاط المنصة)
--   الأسئلة المحلولة = COUNT(user_task_quiz_answers)               (الإجابات الصحيحة فقط)
--   الترتيب: النقاط ثم الأسئلة المحلولة (تنازليًا)، وعند التعادل الأسبق إنجازًا.
--   النقاط مربوطة بالطالب عبر user_id الذي يطابق حسابه (وبريده) في auth.users.
--
-- الخصوصية: البريد الإلكتروني لا يُرجَع أبدًا. الاسم المعروض هو:
--   1) student_name من لوحة الطالب إن غيّره الطالب عن الافتراضي، وإلا
--   2) full_name / name من بيانات الحساب، وإلا
--   3) بريد مُقنَّع مثل  sa***@gmail.com  (أول حرفين + نطاق البريد).
--
-- الصلاحية: متاحة للزوار والمسجَّلين (anon + authenticated). الزائر لا يرى صفًّا خاصًّا به.
-- =====================================================================

CREATE OR REPLACE FUNCTION public.get_rooms_leaderboard(p_limit INTEGER DEFAULT 20)
RETURNS TABLE (
    rank             BIGINT,
    display_name     TEXT,
    points           INTEGER,
    solved_questions INTEGER,
    is_me            BOOLEAN
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid   UUID    := auth.uid();
    v_limit INTEGER := LEAST(GREATEST(COALESCE(p_limit, 20), 1), 100);
BEGIN
    RETURN QUERY
    WITH pts AS (
        SELECT c.user_id,
               SUM(c.awarded_points)::INTEGER AS points,
               MAX(c.completed_at)            AS last_at
          FROM public.user_task_completions c
         GROUP BY c.user_id
    ),
    qs AS (
        SELECT a.user_id, COUNT(*)::INTEGER AS solved
          FROM public.user_task_quiz_answers a
         GROUP BY a.user_id
    ),
    scored AS (
        SELECT p.user_id,
               p.points,
               COALESCE(q.solved, 0) AS solved,
               p.last_at
          FROM pts p
          LEFT JOIN qs q ON q.user_id = p.user_id
         WHERE p.points > 0
    ),
    ranked AS (
        SELECT s.*,
               ROW_NUMBER() OVER (ORDER BY s.points DESC, s.solved DESC, s.last_at ASC) AS rn
          FROM scored s
    )
    SELECT r.rn::BIGINT,
           COALESCE(
               NULLIF(BTRIM(CASE WHEN pr.student_name = 'طالب هندسة زراعية'
                                 THEN NULL ELSE pr.student_name END), ''),
               NULLIF(BTRIM(u.raw_user_meta_data ->> 'full_name'), ''),
               NULLIF(BTRIM(u.raw_user_meta_data ->> 'name'), ''),
               LEFT(SPLIT_PART(COALESCE(u.email, ''), '@', 1), 2) || '***@' ||
                   COALESCE(NULLIF(SPLIT_PART(COALESCE(u.email, ''), '@', 2), ''), '***')
           )::TEXT,
           r.points,
           r.solved,
           COALESCE(r.user_id = v_uid, FALSE)
      FROM ranked r
      JOIN auth.users u ON u.id = r.user_id
      LEFT JOIN public.student_dashboard_profiles pr ON pr.user_id = r.user_id
     WHERE r.rn <= v_limit OR r.user_id = v_uid     -- الأوائل + صفّ المستخدم الحالي دائمًا
     ORDER BY r.rn;
END;
$$;

COMMENT ON FUNCTION public.get_rooms_leaderboard(INTEGER) IS
    'لوحة الشرف: ترتيب الطلاب بنقاط المسار التعليمي وعدد الأسئلة المحلولة. لا تُرجع البريد.';

REVOKE ALL ON FUNCTION public.get_rooms_leaderboard(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_rooms_leaderboard(INTEGER) TO anon, authenticated;
