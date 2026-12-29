/// Deep link route parser for Widget -> App jumps (`duocal://...`).
enum DeepLinkDestination { home, composeCheer, composeTasks, aiStudio, milestones }

class DeepLinkRoute {
  const DeepLinkRoute({
    required this.destination,
    this.entryDate,
  });

  final DeepLinkDestination destination;
  final String? entryDate;

  static DeepLinkRoute parse(Uri uri) {
    if (uri.scheme != 'duocal') {
      return const DeepLinkRoute(destination: DeepLinkDestination.home);
    }

    switch (uri.host) {
      case 'compose':
        final tab = uri.queryParameters['tab'];
        if (tab == 'tasks') {
          return const DeepLinkRoute(destination: DeepLinkDestination.composeTasks);
        }
        return const DeepLinkRoute(destination: DeepLinkDestination.composeCheer);
      case 'studio':
        return DeepLinkRoute(
          destination: DeepLinkDestination.aiStudio,
          entryDate: uri.queryParameters['date'],
        );
      case 'room':
        if (uri.path.contains('milestones')) {
          return const DeepLinkRoute(destination: DeepLinkDestination.milestones);
        }
        return const DeepLinkRoute(destination: DeepLinkDestination.home);
      default:
        return const DeepLinkRoute(destination: DeepLinkDestination.home);
    }
  }
}
