import { useState } from 'react'
import useTodos from './useTodos'

export default function TodoList({ session, profile, onLogout }) {
  const { todos, loading, error, addTodo, toggleTodo, updateTodo, deleteTodo } = useTodos(session)
  const [newTodo, setNewTodo] = useState('')
  const [adding, setAdding] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [editingText, setEditingText] = useState('')

  const handleAddTodo = async (e) => {
    e.preventDefault()
    if (!newTodo.trim()) return

    setAdding(true)
    const success = await addTodo(newTodo)
    if (success) {
      setNewTodo('')
    }
    setAdding(false)
  }

  const handleToggleTodo = async (id, completed) => {
    await toggleTodo(id, completed)
  }

  const handleDeleteTodo = async (id) => {
    if (window.confirm('Are you sure you want to delete this todo?')) {
      await deleteTodo(id)
    }
  }

  const handleEditTodo = (todo) => {
    setEditingId(todo.id)
    setEditingText(todo.title)
  }

  const handleSaveEdit = async () => {
    if (!editingText.trim()) return

    const success = await updateTodo(editingId, editingText)
    if (success) {
      setEditingId(null)
      setEditingText('')
    }
  }

  const handleCancelEdit = () => {
    setEditingId(null)
    setEditingText('')
  }

  return (
    <div className="todo-container">
      <div className="todo-header">
        <div className="profile-info">
          <h2>Welcome, {profile?.full_name || profile?.email || 'User'}!</h2>
          <button onClick={onLogout} className="logout-btn">
            Logout
          </button>
        </div>
        <h1>Your Todos</h1>
      </div>

      <form onSubmit={handleAddTodo} className="add-todo-form">
        <input
          type="text"
          value={newTodo}
          onChange={(e) => setNewTodo(e.target.value)}
          placeholder="Enter a new todo..."
          className="todo-input"
          disabled={adding}
        />
        <button
          type="submit"
          className="create-btn"
          disabled={adding || !newTodo.trim()}
        >
          {adding ? 'Creating...' : 'Create Todo'}
        </button>
      </form>

      {error ? (
        <div className="error-state">
          <p>❌ Error loading todos: {error}</p>
          <p>Make sure you've created the <code>todos</code> table in your Supabase database.</p>
          <button onClick={() => window.location.reload()} className="retry-btn">
            Retry
          </button>
        </div>
      ) : loading ? (
        <div className="loading-state">
          <p>Loading your todos...</p>
        </div>
      ) : (
        <div className="todos-list">
          {todos.length === 0 ? (
            <div className="empty-state">
              <p>No todos yet. Add one above to get started!</p>
            </div>
          ) : (
            todos.map((todo) => (
              <div key={todo.id} className={`todo-item ${todo.completed ? 'completed' : ''}`}>
                {editingId === todo.id ? (
                  <div className="edit-mode">
                    <input
                      type="text"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      className="edit-input"
                      autoFocus
                    />
                    <button onClick={handleSaveEdit} className="save-btn">
                      Save
                    </button>
                    <button onClick={handleCancelEdit} className="cancel-btn">
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="todo-title">{todo.title}</span>
                    <div className="todo-actions">
                      <button
                        onClick={() => handleToggleTodo(todo.id, !todo.completed)}
                        className={`complete-btn ${todo.completed ? 'completed' : ''}`}
                      >
                        {todo.completed ? 'Uncomplete' : 'Complete'}
                      </button>
                      <button
                        onClick={() => handleEditTodo(todo)}
                        className="update-btn"
                      >
                        Update
                      </button>
                      <button
                        onClick={() => handleDeleteTodo(todo.id)}
                        className="delete-btn"
                      >
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}