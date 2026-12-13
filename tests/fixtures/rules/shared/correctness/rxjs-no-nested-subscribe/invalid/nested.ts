user$.subscribe((user) => {
  posts$(user.id).subscribe((posts) => {
    render(user, posts);
  });
});
