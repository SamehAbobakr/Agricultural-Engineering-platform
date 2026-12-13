// =========================================
// لوحة الشرف — أكثر الطلاب نقاطًا وأسئلةً محلولة
// تعتمد على: auth.js, rooms-config.js, rooms-utils.js, rooms-api.js
// كل النصوص تُوضع بـ textContent (لا innerHTML). البريد لا يصل المتصفح أصلًا.
// =========================================

const RoomsLeaderboard = {

    LIMIT: 20,
    root: null,
    lastUserId: undefined,

    init() {
        const lb = RoomsLeaderboard;
        lb.root = document.getElementById('rmLeaderboardBody');
        if (!lb.root) return;

        lb.refresh();

        if (window.PlatformAuth) {
            PlatformAuth.onChange(function (event, session) {
                if (event === 'TOKEN_REFRESHED') return;
                const id = session && session.user ? session.user.id : null;
                if (id === lb.lastUserId) return;
                lb.refresh();
            });
        }
    },

    // استدعاء الدالة مباشرة عبر RoomsApi.run (لا يعتمد على تعديل في rooms-api.js)
    fetchRows(limit) {
        return RoomsApi.run(function (c) {
            return c.rpc('get_rooms_leaderboard', { p_limit: limit });
        }).then(function (res) {
            if (res.error) return res;

            const rows = (Array.isArray(res.data) ? res.data : []).map(function (r) {
                return {
                    rank: Number(r.rank) || 0,
                    name: String(r.display_name || ''),
                    points: Number(r.points) || 0,
                    solved: Number(r.solved_questions) || 0,
                    isMe: r.is_me === true
                };
            });

            return { data: rows, error: null };
        });
    },

    async refresh() {
        const lb = RoomsLeaderboard;
        const session = await RoomsApi.getSession();
        lb.lastUserId = session && session.user ? session.user.id : null;

        lb.root.setAttribute('aria-busy', 'true');
        const res = await lb.fetchRows(lb.LIMIT);
        lb.root.setAttribute('aria-busy', 'false');

        if (res.error) {
            console.error('تعذّر جلب لوحة الشرف:', res.error);
            lb.renderMessage('تعذّر تحميل لوحة الشرف الآن. حاول مرة أخرى لاحقًا.', false);
            return;
        }

        if (!res.data.length) {
            lb.renderMessage('لا يوجد ترتيب بعد. كن أول من يجمع النقاط!', false);
            return;
        }

        lb.render(res.data);
    },

    renderMessage(text, withLogin) {
        const el = RoomsUtils.el;
        RoomsUtils.clear(RoomsLeaderboard.root);

        const kids = [el('p', { text: text })];
        if (withLogin) {
            kids.push(el('a', {
                className: 'rm-btn',
                text: 'تسجيل الدخول',
                attrs: { href: '../login.html' }
            }));
        }
        RoomsLeaderboard.root.appendChild(el('div', { className: 'rm-guest' }, kids));
    },

    render(rows) {
        const el = RoomsUtils.el;
        const medals = { 1: '🥇', 2: '🥈', 3: '🥉' };
        const root = RoomsLeaderboard.root;
        RoomsUtils.clear(root);

        const head = el('div', { className: 'rm-lb-row rm-lb-head', attrs: { 'aria-hidden': 'true' } }, [
            el('span', { text: 'الترتيب' }),
            el('span', { text: 'الطالب' }),
            el('span', { text: 'الأسئلة' }),
            el('span', { text: 'النقاط' })
        ]);

        const list = el('ol', { className: 'rm-lb-list' });

        rows.forEach(function (r, i) {
            // فاصل بين الأوائل وصفّ المستخدم إن كان خارجهم
            const prev = rows[i - 1];
            if (prev && r.rank - prev.rank > 1) {
                list.appendChild(el('li', { className: 'rm-lb-gap', text: '⋯', attrs: { 'aria-hidden': 'true' } }));
            }

            const top = r.rank >= 1 && r.rank <= 3;
            const cls = 'rm-lb-row' + (top ? ' rm-lb-top rm-lb-top-' + r.rank : '') + (r.isMe ? ' rm-lb-me' : '');

            list.appendChild(el('li', { className: cls, attrs: { value: r.rank } }, [
                el('span', { className: 'rm-lb-rank', text: medals[r.rank] || RoomsUtils.num(r.rank) }),
                el('span', { className: 'rm-lb-name' }, [
                    el('span', { text: r.name || 'طالب' }),
                    r.isMe ? el('em', { className: 'rm-lb-you', text: 'أنت' }) : null
                ]),
                el('span', { className: 'rm-lb-solved', text: RoomsUtils.num(r.solved) }),
                el('span', { className: 'rm-lb-points', text: RoomsUtils.num(r.points) })
            ]));
        });

        root.appendChild(head);
        root.appendChild(list);
    }
};

(function () {
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', RoomsLeaderboard.init);
    } else {
        RoomsLeaderboard.init();
    }
})();
