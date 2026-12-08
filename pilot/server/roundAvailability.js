export const acceptedCount = `(SELECT count(*) FROM pilot_requests q WHERE q.round_id = r.id AND q.status = 'accepted')`
export const roundIsUpcoming = (row, now) => row.state === 'scheduled' && row.starts_at > now
export const openSpots = (row, now) => roundIsUpcoming(row, now) ? Math.max(0, row.capacity - row.accepted) : 0
