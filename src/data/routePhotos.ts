import movementRoutes from "./movementRoutes.json"
import gymBRoutes from "./gymBRoutes.json"

/** Bundled route photos for every gym: one colour in one photo is one route. */
export const photoRoutes = [...movementRoutes, ...gymBRoutes]

export const photoRoute = (id: string) => photoRoutes.find((route) => route.id === id)

export { movementRoutes, gymBRoutes }
