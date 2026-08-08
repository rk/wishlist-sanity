import type { FC } from "hono/jsx";
import type { Wishlist } from "$lib/types";

export const ListDescriptions: FC<{ lists: Wishlist[] }> = ({ lists }) => {
  const withDescriptions = lists.filter((list) => list.description?.trim());

  if (withDescriptions.length === 0) {
    return null;
  }

  return (
    <div id="list-descriptions" class="list-descriptions" hidden>
      {withDescriptions.map((list) => (
        <figure class="list-speech" data-list={list.slug} hidden>
          <span class="list-speech-emoji" aria-hidden="true">
            🤵🏼‍♂️
          </span>
          <blockquote class="list-speech-bubble">
            <p>{list.description}</p>
          </blockquote>
        </figure>
      ))}
    </div>
  );
};
