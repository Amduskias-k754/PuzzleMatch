// ============================================================================
// COUCHE D'ACCÈS AUX DONNÉES (DATA ACCESS LAYER)
// ============================================================================

const SUPABASE_URL = 'https://vikhisxggmxoordxoimx.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_02chMb7mRaQhDkhWjQsMbw_zgL6LBYO';

// Initialisation privée du client Supabase
const _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

const Database = {
    // --- 1. AUTHENTIFICATION ---
    async signUp(email, password, inGameId, chief, kingdom) {
        const { data, error } = await _db.auth.signUp({ email, password });
        if (error) throw error;

        if (data.user) {
            await _db.from('users').insert({ id: data.user.id, email: email });
            const { error: playerErr } = await _db.from('players').insert({
                in_game_id: inGameId,
                user_id: data.user.id,
                player_nick: chief,
                kingdom: kingdom
            });
            if (playerErr) throw playerErr;
        }
        return data.user;
    },

    async signIn(email, password) {
        const { data, error } = await _db.auth.signInWithPassword({ email, password });
        if (error) throw error;
        return data.user;
    },

    async signOut() {
        await _db.auth.signOut();
        window.location.href = 'index.html';
    },

    async getSessionUser() {
        const { data: { session } } = await _db.auth.getSession();
        return session ? session.user : null;
    },

    async resetPassword(email) {
        const { error } = await _db.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + '/index.html'
        });
        if (error) throw error;
    },

    // --- 2. DONNÉES DU JEU & CATALOGUE ---
    async getActiveCatalog() {
        const [colorsRes, collectionRes] = await Promise.all([
            _db.from('colors').select('*'),
            _db.from('collections')
               .select(`
                   *,
                   puzzles (*)
               `)
               .eq('status', 'active')
               .single()
        ]);

        if (colorsRes.error) throw colorsRes.error;
        if (collectionRes.error) throw collectionRes.error;

        return {
            colors: colorsRes.data,
            collection: collectionRes.data,
            puzzles: collectionRes.data.puzzles
        };
    },

    async getMyPlayers(userId) {
        const { data, error } = await _db
            .from('players')
            .select(`
                *,
                tribes (short_code, full_name)
            `)
            .eq('user_id', userId);

        if (error) throw error;
        return data;
    },

    async createPlayer(userId, inGameId, playerNick, kingdom, tribeId = null) {
        const { data, error } = await _db
            .from('players')
            .insert({
                user_id: userId,
                in_game_id: inGameId,
                player_nick: playerNick,
                kingdom: kingdom,
                tribe_id: tribeId
            })
            .select(`
                *,
                tribes (short_code, full_name)
            `)
            .single();

        if (error) throw error;
        return data;
    },

    async getPlayerInventory(inGameId) {
        const { data, error } = await _db
            .from('user_inventory')
            .select('*')
            .eq('in_game_id', inGameId);

        if (error) throw error;
        return data;
    },

    async updatePieceQuantity(inGameId, puzzleId, partNumber, newQuantity) {
        const { data, error } = await _db
            .from('user_inventory')
            .upsert({
                in_game_id: inGameId,
                puzzle_id: puzzleId,
                part_number: partNumber,
                quantity: Math.max(0, newQuantity)
            }, {
                onConflict: 'in_game_id, puzzle_id, part_number'
            })
            .select()
            .single();

        if (error) throw error;
        return data;
    },

    async getInventoryHistory(userId, limit = 50) {
        const { data, error } = await _db
            .from('inventory_history')
            .select(`
                *,
                puzzles (name)
            `)
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) throw error;
        return data;
    },

    async getAllTribes() {
        const { data, error } = await _db
            .from('tribes')
            .select('*')
            .order('short_code', { ascending: true });
        if (error) throw error;
        return data;
    },

    async updatePlayer(inGameId, updates) {
        // updates contient { player_nick, kingdom, tribe_id }
        const { data, error } = await _db
            .from('players')
            .update(updates)
            .eq('in_game_id', inGameId)
            .select('*, tribes (short_code, full_name)')
            .single();
        if (error) throw error;
        return data;
    },

    async deletePlayer(inGameId) {
        const { error } = await _db
            .from('players')
            .delete()
            .eq('in_game_id', inGameId);
        if (error) throw error;
    },

    async getTribeInventory(tribeId) {
        if (!tribeId) return [];
        const { data, error } = await _db
            .from('players')
            .select(`
                in_game_id,
                player_nick,
                kingdom,
                user_inventory (
                    puzzle_id,
                    part_number,
                    quantity
                )
            `)
            .eq('tribe_id', tribeId);

        if (error) throw error;
        return data;
    },
};