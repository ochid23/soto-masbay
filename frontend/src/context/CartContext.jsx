import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

const CART_KEY = 'sotomasbay_cart_v1'
const NOTE_KEY = 'sotomasbay_note_v1'
const TABLE_KEY = 'sotomasbay_table_v1'
const STARTED_KEY = 'sotomasbay_started_v1'
const LAST_ORDER_KEY = 'sotomasbay_last_order_id'

const CartContext = createContext(null)

function readSessionJSON(key, fallback) {
  try {
    const raw = sessionStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => readSessionJSON(CART_KEY, {}))
  const [note, setNote] = useState(() => {
    try {
      return sessionStorage.getItem(NOTE_KEY) || ''
    } catch {
      return ''
    }
  })
  const [meja, setMejaState] = useState(() => {
    try {
      const saved = Number.parseInt(sessionStorage.getItem(TABLE_KEY), 10)
      return Number.isInteger(saved) && saved >= 1 && saved <= 50 ? saved : 5
    } catch {
      return 5
    }
  })
  const [sudahMulai, setSudahMulaiState] = useState(() => {
    try {
      return sessionStorage.getItem(STARTED_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [lastOrderId, setLastOrderIdState] = useState(() => {
    try {
      return localStorage.getItem(LAST_ORDER_KEY) || ''
    } catch {
      return ''
    }
  })

  useEffect(() => {
    try {
      sessionStorage.setItem(CART_KEY, JSON.stringify(items))
    } catch {
      // ignore storage errors
    }
  }, [items])

  useEffect(() => {
    try {
      sessionStorage.setItem(NOTE_KEY, note)
    } catch {
      // ignore
    }
  }, [note])

  const setMeja = useCallback((nomor) => {
    const parsed = Number.parseInt(nomor, 10)
    const valid = Number.isInteger(parsed) && parsed >= 1 && parsed <= 50 ? parsed : 5
    setMejaState(valid)
    try {
      sessionStorage.setItem(TABLE_KEY, String(valid))
    } catch {
      // ignore
    }
  }, [])

  const mulaiPesan = useCallback(
    (nomor) => {
      if (nomor !== undefined) setMeja(nomor)
      setSudahMulaiState(true)
      try {
        sessionStorage.setItem(STARTED_KEY, 'true')
      } catch {
        // ignore
      }
    },
    [setMeja],
  )

  const setLastOrderId = useCallback((orderId) => {
    const val = orderId || ''
    setLastOrderIdState(val)
    try {
      if (val) localStorage.setItem(LAST_ORDER_KEY, val)
      else localStorage.removeItem(LAST_ORDER_KEY)
    } catch {
      // ignore
    }
  }, [])

  const addItem = useCallback((menuItem) => {
    if (!menuItem || menuItem.isAvailable === false) return
    const id = menuItem.id
    const tempOpts = Array.isArray(menuItem.temperatureOptions) ? menuItem.temperatureOptions : []
    const defaultTemp = tempOpts.includes('dingin') ? 'dingin' : tempOpts[0] || null

    setItems((prev) => {
      const existing = prev[id]
      if (existing) {
        if (existing.quantity >= 50) return prev
        return {
          ...prev,
          [id]: {
            ...existing,
            name: menuItem.name,
            price: menuItem.price,
            category: menuItem.category,
            temperatureOptions: tempOpts,
            quantity: existing.quantity + 1,
          },
        }
      }
      return {
        ...prev,
        [id]: {
          menuId: id,
          code: menuItem.code,
          name: menuItem.name,
          price: menuItem.price,
          category: menuItem.category,
          temperatureOptions: tempOpts,
          temperature: defaultTemp,
          quantity: 1,
        },
      }
    })
  }, [])

  const incrementItem = useCallback((menuId) => {
    setItems((prev) => {
      const existing = prev[menuId]
      if (!existing || existing.quantity >= 50) return prev
      return {
        ...prev,
        [menuId]: { ...existing, quantity: existing.quantity + 1 },
      }
    })
  }, [])

  const decrementItem = useCallback((menuId) => {
    setItems((prev) => {
      const existing = prev[menuId]
      if (!existing) return prev
      if (existing.quantity <= 1) {
        const next = { ...prev }
        delete next[menuId]
        return next
      }
      return {
        ...prev,
        [menuId]: { ...existing, quantity: existing.quantity - 1 },
      }
    })
  }, [])

  const removeItem = useCallback((menuId) => {
    setItems((prev) => {
      const next = { ...prev }
      delete next[menuId]
      return next
    })
  }, [])

  const setItemTemperature = useCallback((menuId, temperature) => {
    setItems((prev) => {
      const existing = prev[menuId]
      if (!existing) return prev
      return {
        ...prev,
        [menuId]: { ...existing, temperature },
      }
    })
  }, [])

  const clearCart = useCallback(() => {
    setItems({})
    setNote('')
    try {
      sessionStorage.removeItem(CART_KEY)
      sessionStorage.removeItem(NOTE_KEY)
    } catch {
      // ignore
    }
  }, [])

  const cartList = useMemo(() => Object.values(items), [items])

  const totalItems = useMemo(
    () => cartList.reduce((acc, item) => acc + item.quantity, 0),
    [cartList],
  )

  const totalPrice = useMemo(
    () => cartList.reduce((acc, item) => acc + item.quantity * item.price, 0),
    [cartList],
  )

  const value = useMemo(
    () => ({
      items,
      cartList,
      totalItems,
      totalPrice,
      note,
      setNote,
      meja,
      setMeja,
      sudahMulai,
      mulaiPesan,
      lastOrderId,
      setLastOrderId,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      setItemTemperature,
      clearCart,
    }),
    [
      items,
      cartList,
      totalItems,
      totalPrice,
      note,
      meja,
      setMeja,
      sudahMulai,
      mulaiPesan,
      lastOrderId,
      setLastOrderId,
      addItem,
      incrementItem,
      decrementItem,
      removeItem,
      setItemTemperature,
      clearCart,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart harus digunakan di dalam CartProvider')
  return ctx
}
