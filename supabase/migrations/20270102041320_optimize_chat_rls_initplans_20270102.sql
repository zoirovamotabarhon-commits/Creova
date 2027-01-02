-- Avoid re-evaluating auth.uid() for every row in chat RLS predicates.
-- The predicates retain the same ownership checks; scalar subqueries let
-- PostgreSQL evaluate auth.uid() once per statement.

ALTER POLICY "Users can create their own conversations"
  ON public.chat_conversations
  WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY "Users can delete their own conversations"
  ON public.chat_conversations
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can read their own conversations"
  ON public.chat_conversations
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can update their own conversations"
  ON public.chat_conversations
  USING ((select auth.uid()) = user_id)
  WITH CHECK ((select auth.uid()) = user_id);

ALTER POLICY "Users can create their own messages"
  ON public.chat_messages
  WITH CHECK (
    (select auth.uid()) = user_id
    AND EXISTS (
      SELECT 1
      FROM public.chat_conversations
      WHERE chat_conversations.id = chat_messages.conversation_id
        AND chat_conversations.user_id = (select auth.uid())
    )
  );

ALTER POLICY "Users can delete their own messages"
  ON public.chat_messages
  USING ((select auth.uid()) = user_id);

ALTER POLICY "Users can read their own messages"
  ON public.chat_messages
  USING ((select auth.uid()) = user_id);
