user$.pipe(switchMap((u) => posts$(u.id))).subscribe((posts) => render(posts));
