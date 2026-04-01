import { useEffect, useState, useCallback } from 'react'
import { isSupabaseConfigured, supabase } from './supabaseClient'

export default function useTodos(session) {
  const [todos, setTodos] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  const fetchTodos = useCallback(async () => {
    if (!supabase || !session?.user) return

    setLoading(true)
    setError(null)
    try {
      const { data, error } = await supabase
        .from('todos')
        .select('*')
        .eq('user_id', session.user.id)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Error fetching todos:', error)
        setError(error.message)
        return
      }

      setTodos(data || [])
    } catch (error) {
      console.error('Error fetching todos:', error)
      setError(error.message)
    } finally {
      setLoading(false)
    }
  }, [session?.user])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !session?.user) {
      setTodos([])
      setError(null)
      return
    }

    fetchTodos()
  }, [fetchTodos, session?.user])

  const addTodo = async (title) => {
    if (!supabase || !session?.user || !title.trim()) return

    try {
      const { data, error } = await supabase
        .from('todos')
        .insert({
          user_id: session.user.id,
          title: title.trim(),
          completed: false,
        })
        .select()
        .single()

      if (error) {
        console.error('Error adding todo:', error)
        return false
      }

      setTodos(prev => [data, ...prev])
      return true
    } catch (error) {
      console.error('Error adding todo:', error)
      return false
    }
  }

  const toggleTodo = async (id, completed) => {
    if (!supabase || !session?.user) return

    try {
      const { error } = await supabase
        .from('todos')
        .update({ completed })
        .eq('id', id)
        .eq('user_id', session.user.id)

      if (error) {
        console.error('Error updating todo:', error)
        return false
      }

      setTodos(prev =>
        prev.map(todo =>
          todo.id === id ? { ...todo, completed } : todo
        )
      )
      return true
    } catch (error) {
      console.error('Error updating todo:', error)
      return false
    }
  }

  const updateTodo = async (id, title) => {
    if (!supabase || !session?.user || !title.trim()) return

    try {
      const { error } = await supabase
        .from('todos')
        .update({ title: title.trim() })
        .eq('id', id)
        .eq('user_id', session.user.id)

      if (error) {
        console.error('Error updating todo:', error)
        return false
      }

      setTodos(prev =>
        prev.map(todo =>
          todo.id === id ? { ...todo, title: title.trim() } : todo
        )
      )
      return true
    } catch (error) {
      console.error('Error updating todo:', error)
      return false
    }
  }

  const deleteTodo = async (id) => {
    if (!supabase || !session?.user) return

    try {
      const { error } = await supabase
        .from('todos')
        .delete()
        .eq('id', id)
        .eq('user_id', session.user.id)

      if (error) {
        console.error('Error deleting todo:', error)
        return false
      }

      setTodos(prev => prev.filter(todo => todo.id !== id))
      return true
    } catch (error) {
      console.error('Error deleting todo:', error)
      return false
    }
  }

  return {
    todos,
    loading,
    error,
    addTodo,
    toggleTodo,
    updateTodo,
    deleteTodo,
    refetch: fetchTodos,
  }
}