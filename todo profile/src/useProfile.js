import { useEffect, useState } from 'react'
import { isSupabaseConfigured, supabase } from './supabaseClient'

export default function useProfile(session) {
  const [profile, setProfile] = useState(() => {
    // Initialize based on session availability
    if (!isSupabaseConfigured || !supabase || !session?.user) {
      return null
    }
    return null // Will be set by effect
  })

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase || !session?.user) {
      return
    }

    const userId = session.user.id

    const fetchOrCreateProfile = async () => {
      try {
        const { data, error } = await supabase
          .from('todo_profiles')
          .select('*')
          .eq('id', userId)
          .single()

        if (error && error.code !== 'PGRST116') {
          console.error('Error fetching profile:', error)
          setProfile(null)
          return
        }

        if (!data) {
          const { data: newProfile, error: insertError } = await supabase
            .from('todo_profiles')
            .insert({
              id: userId,
              email: session.user.email,
              full_name: session.user.user_metadata?.full_name || '',
              last_sign_in: new Date().toISOString(),
            })
            .select()
            .single()

          if (insertError) {
            console.error('Error creating profile:', insertError)
            setProfile(null)
            return
          }

          setProfile(newProfile)
          return
        }

        const { error: updateError } = await supabase
          .from('todo_profiles')
          .update({
            email: session.user.email,
            full_name: session.user.user_metadata?.full_name || data.full_name || '',
            last_sign_in: new Date().toISOString(),
          })
          .eq('id', userId)

        if (updateError) {
          console.error('Error updating last_sign_in:', updateError)
        }

        setProfile({
          ...data,
          email: session.user.email,
          full_name: session.user.user_metadata?.full_name || data.full_name || '',
          last_sign_in: new Date().toISOString(),
        })
      } catch (error) {
        console.error('Error in fetchOrCreateProfile:', error)
        setProfile(null)
      }
    }

    fetchOrCreateProfile()
  }, [session?.user?.id, session?.user?.email, session?.user?.user_metadata?.full_name, session?.user])

  return profile
}
